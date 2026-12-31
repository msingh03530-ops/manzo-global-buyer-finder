// Public standalone product pages + click-tracked redirects.
//   GET /p/<productId>            → clean standalone product view (HTML)
//   GET /r/<leadId>/<productId>   → logs the click, then 302 to /p/<productId>
//
// Security: purchase_price is NEVER selected or rendered here — the public
// view only reads name, photo, description, selling price and category name.
// Only path segments inside the function are used for queries (no raw URL
// data is echoed into the HTML), and all dynamic values are HTML-escaped.

import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<style>
  body { margin:0; background:#fafaf7; color:#111827; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
  .wrap { max-width:560px; margin:0 auto; padding:48px 20px; }
  .card { background:#fff; border:1px solid #e5e7eb; border-radius:20px; overflow:hidden; box-shadow:0 10px 30px rgba(0,0,0,.06); }
  .card img { width:100%; display:block; object-fit:cover; max-height:340px; }
  .pad { padding:24px; }
  .cat { font-size:11px; letter-spacing:.08em; text-transform:uppercase; font-weight:700; color:#a16207; margin:0 0 6px; }
  h1 { font-size:22px; margin:0 0 10px; line-height:1.2; }
  p.desc { font-size:14px; color:#4b5563; line-height:1.6; margin:0 0 16px; white-space:pre-line; }
  .price { font-size:18px; font-weight:700; }
  .foot { margin-top:28px; font-size:12px; color:#9ca3af; line-height:1.6; }
</style>
</head>
<body>
<div class="wrap"><div class="card">${body}</div></div>
</body>
</html>`;
}

function notFound(): Response {
  return new Response(
    page("Product not found", `<div class="pad"><h1>Product not found</h1><p class="desc">This product link is no longer valid.</p></div>`),
    { status: 404, headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8" } },
  );
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Use GET" }), { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const url = new URL(req.url);
    const segments = url.pathname.split("/").filter(Boolean);

    // …/product-page/r/<leadId>/<productId>?trk=<trackingNo>
    if (segments[segments.length - 3] === "r") {
      const leadId = decodeURIComponent(segments[segments.length - 2]).slice(0, 120);
      const productId = segments[segments.length - 1];
      const trackingNo = (url.searchParams.get("trk") ?? "").slice(0, 120);
      if (leadId && trackingNo && /^[0-9a-f-]{36}$/i.test(productId) && /^[0-9a-f-]{36}$/i.test(trackingNo)) {
        // Log the click; failure to log must not block the redirect.
        await admin.from("product_link_clicks").insert({ lead_id: leadId, product_id: productId });
        // Mark the tracking row as clicked, with click count and last-event time (best-effort).
        const { data: trackRow } = await admin
          .from("email_tracking")
          .select("click_count, clicked_at")
          .eq("id", trackingNo)
          .maybeSingle();
        if (trackRow) {
          const now = new Date().toISOString();
          await admin
            .from("email_tracking")
            .update({
              click_count: (trackRow.click_count ?? 0) + 1,
              clicked_at: trackRow.clicked_at ?? now,
              last_event_at: now,
            })
            .eq("id", trackingNo);
        }
      }
      const cleanUrl = new URL(`/p/${productId}`, url.origin);
      return new Response(null, { status: 302, headers: { ...corsHeaders, Location: cleanUrl.toString() } });
    }

    // …/product-page/p/<productId>
    const productId = segments[segments.length - 1] ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(productId)) return notFound();

    const { data, error } = await admin
      .from("products")
      .select("name, description, price, currency, photo_url, product_categories(name)")
      .eq("id", productId)
      .maybeSingle();
    if (error || !data) return notFound();

    const row = data as { name: string; description: string; price: number | null; currency: string; photo_url: string; product_categories: { name: string } | { name: string }[] | null };
    const catRaw = row.product_categories;
    const categoryName = Array.isArray(catRaw) ? (catRaw[0]?.name ?? "") : (catRaw?.name ?? "");

    const photo = row.photo_url
      ? `<img src="${esc(row.photo_url)}" alt="${esc(row.name)}" />`
      : "";
    const priceHtml = row.price != null
      ? `<span class="price">${esc(row.currency)} ${esc(String(row.price))}</span>`
      : `<span class="price">Price on request</span>`;

    const html = page(
      row.name,
      `${photo}<div class="pad">
        ${categoryName ? `<p class="cat">${esc(categoryName)}</p>` : ""}
        <h1>${esc(row.name)}</h1>
        ${row.description ? `<p class="desc">${esc(row.description)}</p>` : ""}
        ${priceHtml}
        <div class="foot">Manjit Singh<br/>YouTube Creator | Manjit Blogger</div>
      </div>`,
    );

    return new Response(html, { headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8" } });
  } catch {
    return notFound();
  }
});
