// Public standalone product pages + click-tracked redirects.
//   GET /p/<productId>            → clean standalone buyer view (HTML)
//   GET /r/<leadId>/<productId>   → logs the click, then 302 to /p/<productId>
//
// This is the buyer-facing estimate view for Manzo Global Enterprise.
// The estimate label is hardcoded as "Order Estimate" — the words
// "Kachha Bill" must never appear anywhere in this view.
//
// Security: purchase_price is NEVER selected or rendered here. The buyer
// view reads only buyer-safe fields (name, photo, description, selling
// price, MRP, wholesale price, MOQs, category name). All dynamic values
// are HTML-escaped; only path segments inside the function are queried.

import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

// Hardcoded seller-side estimate label (buyer-facing). Fixed by design.
const ESTIMATE_LABEL = "Order Estimate";

const BRAND_NAME = "Manzo Global Enterprise";
const BRAND_TAGLINE = "Mobile Accessories & Affordable Consumer Electronics";
// Fixed English audience header, per the email-link buyer view design.
const AUDIENCE_LINES = [
  "Single Buyer (Normal Customer)",
  "Seller / Reseller — Low-Price Electronics Accessories",
];

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function rupees(n: number): string {
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<style>
  body { margin:0; background:#f6f5f1; color:#111827; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
  .wrap { max-width:560px; margin:0 auto; padding:32px 16px 48px; }
  .brand { text-align:center; padding:20px 16px 16px; }
  .brand .logo { display:inline-flex; align-items:center; justify-content:center; width:44px; height:44px; border-radius:14px; background:#111827; color:#fbbf24; font-weight:800; font-size:20px; margin-bottom:10px; }
  .brand h2 { margin:0; font-size:17px; letter-spacing:.02em; }
  .brand p { margin:3px 0 0; font-size:11.5px; color:#6b7280; letter-spacing:.04em; }
  .aud { margin:14px 16px 0; display:flex; flex-direction:column; gap:6px; }
  .aud span { display:block; text-align:center; font-size:12px; font-weight:600; color:#374151; background:#fff7ed; border:1px solid #fde68a; border-radius:999px; padding:6px 12px; line-height:1.4; }
  .card { background:#fff; border:1px solid #e5e7eb; border-radius:20px; overflow:hidden; box-shadow:0 10px 30px rgba(0,0,0,.06); }
  .card img { width:100%; display:block; object-fit:cover; max-height:340px; }
  .pad { padding:24px; }
  .cat { font-size:11px; letter-spacing:.08em; text-transform:uppercase; font-weight:700; color:#a16207; margin:0 0 6px; }
  h1 { font-size:22px; margin:0 0 10px; line-height:1.2; }
  p.desc { font-size:14px; color:#4b5563; line-height:1.6; margin:0 0 18px; white-space:pre-line; }
  .estimate { border-top:1px dashed #e5e7eb; padding-top:18px; }
  .estimate .label { font-size:11px; letter-spacing:.1em; text-transform:uppercase; font-weight:700; color:#92400e; margin:0 0 10px; }
  .rows { display:flex; flex-direction:column; gap:8px; }
  .row { display:flex; justify-content:space-between; align-items:baseline; gap:12px; font-size:14px; }
  .row .k { color:#6b7280; }
  .row .v { font-weight:600; white-space:nowrap; }
  .row.total { border-top:1px solid #f3f4f6; padding-top:10px; margin-top:4px; }
  .row.total .v { font-size:18px; font-weight:800; }
  .muted { font-size:11.5px; color:#9ca3af; margin-top:12px; line-height:1.6; }
  .foot { margin-top:24px; text-align:center; font-size:12px; color:#9ca3af; line-height:1.7; }
  .foot .name { color:#374151; font-weight:700; }
</style>
</head>
<body>
<div class="wrap">
  <div class="brand">
    <span class="logo">M</span>
    <h2>${esc(BRAND_NAME)}</h2>
    <p>${esc(BRAND_TAGLINE)}</p>
  </div>
  <div class="aud">
    ${AUDIENCE_LINES.map((line) => `<span>${esc(line)}</span>`).join("")}
  </div>
  <div class="card">${body}</div>
</div>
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

    // Buyer-safe fields only — purchase_price is deliberately not selected.
    const { data, error } = await admin
      .from("products")
      .select("name, description, price, mrp, wholesale_price, retail_moq, wholesale_moq, photo_url, product_categories(name)")
      .eq("id", productId)
      .maybeSingle();
    if (error || !data) return notFound();

    const row = data as {
      name: string;
      description: string;
      price: number | null;
      mrp: number | null;
      wholesale_price: number | null;
      retail_moq: number;
      wholesale_moq: number | null;
      photo_url: string;
      product_categories: { name: string } | { name: string }[] | null;
    };
    const catRaw = row.product_categories;
    const categoryName = Array.isArray(catRaw) ? (catRaw[0]?.name ?? "") : (catRaw?.name ?? "");

    const photo = row.photo_url
      ? `<img src="${esc(row.photo_url)}" alt="${esc(row.name)}" />`
      : "";

    const estimateRows: string[] = [];
    if (row.price != null) {
      estimateRows.push(`<div class="row"><span class="k">Single piece</span><span class="v">${rupees(row.price)}</span></div>`);
    }
    if (row.mrp != null) {
      estimateRows.push(`<div class="row"><span class="k">MRP</span><span class="v">${rupees(row.mrp)}</span></div>`);
    }
    if (row.wholesale_price != null) {
      const bulkMoq = row.wholesale_moq != null ? ` (min. order ${row.wholesale_moq} pcs)` : "";
      estimateRows.push(`<div class="row"><span class="k">Bulk / wholesale${esc(bulkMoq)}</span><span class="v">${rupees(row.wholesale_price)}</span></div>`);
    }
    if (row.price == null && row.wholesale_price == null) {
      estimateRows.push(`<div class="row"><span class="k">Price</span><span class="v">On request</span></div>`);
    }
    const moqNote = row.retail_moq > 1
      ? `<p class="muted">Minimum order for single-piece purchase: ${row.retail_moq} pcs.</p>`
      : "";

    const html = page(
      row.name,
      `${photo}<div class="pad">
        ${categoryName ? `<p class="cat">${esc(categoryName)}</p>` : ""}
        <h1>${esc(row.name)}</h1>
        ${row.description ? `<p class="desc">${esc(row.description)}</p>` : ""}
        <div class="estimate">
          <p class="label">${esc(ESTIMATE_LABEL)}</p>
          <div class="rows">${estimateRows.join("")}</div>
          ${moqNote}
          <p class="muted">To confirm this ${esc(ESTIMATE_LABEL.toLowerCase())}, reply to the email you received — we will share the final amount for your quantity.</p>
        </div>
        <div class="foot"><span class="name">Manjit Singh</span><br/>${esc(BRAND_NAME)}<br/>YouTube Creator | Manjit Blogger</div>
      </div>`,
    );

    return new Response(html, { headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8" } });
  } catch {
    return notFound();
  }
});
