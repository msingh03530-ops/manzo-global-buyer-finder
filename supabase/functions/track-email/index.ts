// Email open/click tracking.
//   POST { type: 'record', lead_id, company_name, recipient, subject }
//       → { id } (the tracking number used in /r/...?trk=<id> links)
//   GET ?type=open&id=<id>            → 1x1 pixel; increments open_count
//   GET ?type=click&id=<id>&to=<url>  → increments click_count, 302 to <url>
//
// Every event updates who (recipient), what (lead/subject), when
// (opened_at/clicked_at/last_event_at) and how often (counts).

import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const PIXEL = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00,
  0x00, 0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0x2c, 0x00, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x44, 0x01, 0x00, 0x3b,
]);

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const UUID_RE = /^[0-9a-f-]{36}$/i;

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );
    const url = new URL(req.url);
    const type = url.searchParams.get("type") ?? "";

    // ---- Open pixel --------------------------------------------------
    if (type === "open") {
      const id = url.searchParams.get("id") ?? "";
      if (!UUID_RE.test(id)) return new Response(PIXEL, { headers: { ...corsHeaders, "Content-Type": "image/gif" } });
      const { data } = await admin
        .from("email_tracking")
        .select("open_count, recipient, subject")
        .eq("id", id)
        .maybeSingle();
      if (data) {
        const now = new Date().toISOString();
        await admin
          .from("email_tracking")
          .update({
            open_count: (data.open_count ?? 0) + 1,
            opened_at: data.opened_at ?? now,
            last_event_at: now,
          })
          .eq("id", id);
        console.log(JSON.stringify({ event: "open", id, recipient: data.recipient, subject: data.subject, at: now }));
      }
      return new Response(PIXEL, { headers: { ...corsHeaders, "Content-Type": "image/gif" } });
    }

    // ---- Click redirect ----------------------------------------------
    if (type === "click") {
      const id = url.searchParams.get("id") ?? "";
      const to = url.searchParams.get("to") ?? "";
      // Only allow http(s) destinations — never javascript:/data: etc.
      let dest: URL | null = null;
      try { dest = new URL(to); } catch { dest = null; }
      if (!dest || (dest.protocol !== "http:" && dest.protocol !== "https:")) {
        return json({ error: "Invalid redirect target" }, 400);
      }
      if (!UUID_RE.test(id)) return new Response(null, { status: 302, headers: { ...corsHeaders, Location: dest.toString() } });

      const { data } = await admin
        .from("email_tracking")
        .select("click_count, recipient, subject")
        .eq("id", id)
        .maybeSingle();
      if (data) {
        const now = new Date().toISOString();
        await admin
          .from("email_tracking")
          .update({
            click_count: (data.click_count ?? 0) + 1,
            clicked_at: data.clicked_at ?? now,
            last_event_at: now,
          })
          .eq("id", id);
        console.log(JSON.stringify({ event: "click", id, recipient: data.recipient, subject: data.subject, to: dest.toString(), at: now }));
      }
      return new Response(null, { status: 302, headers: { ...corsHeaders, Location: dest.toString() } });
    }

    // ---- Create / reuse a tracking row --------------------------------
    if (req.method === "POST" && type === "record") {
      const input = await req.json().catch(() => ({})) as {
        lead_id?: string; company_name?: string; recipient?: string; subject?: string;
      };
      const leadId = (input.lead_id ?? "").trim();
      const recipient = (input.recipient ?? "").trim();
      if (!leadId || !recipient) {
        return json({ error: "lead_id and recipient are required" }, 400);
      }
      const { data: existing } = await admin
        .from("email_tracking")
        .select("id")
        .eq("lead_id", leadId)
        .eq("recipient", recipient)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existing?.id) return json({ id: existing.id });

      const { data: created, error } = await admin
        .from("email_tracking")
        .insert({
          lead_id: leadId.slice(0, 120),
          company_name: (input.company_name ?? "").slice(0, 200),
          recipient: recipient.slice(0, 200),
          subject: (input.subject ?? "").slice(0, 300),
        })
        .select("id")
        .maybeSingle();
      if (error || !created) return json({ error: "Could not create tracking record" }, 500);
      return json({ id: created.id });
    }

    return json({ error: "Unknown type — use ?type=open|click or POST {type:'record'}" }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "tracking failed";
    return json({ error: message }, 500);
  }
});
