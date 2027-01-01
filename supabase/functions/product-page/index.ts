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

function page(title: string, body: string, pricingData = "", productId = ""): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
${pricingData ? `<script type="application/json" id="pricing">${pricingData}</script>` : ""}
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
  .tiers { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:0 0 14px; }
  .tier { position:relative; border:1.5px solid #e5e7eb; border-radius:12px; padding:10px 12px; cursor:pointer; background:#fff; }
  .tier input { position:absolute; opacity:0; }
  .tier .tname { font-size:12px; font-weight:700; color:#111827; }
  .tier .tprice { font-size:13px; color:#6b7280; margin-top:2px; }
  .tier.sel { border-color:#f59e0b; background:#fffbeb; }
  .tier.dis { opacity:.45; cursor:not-allowed; }
  .qty { display:flex; align-items:center; gap:10px; margin:0 0 14px; }
  .qty input { width:90px; padding:8px 10px; border:1px solid #e5e7eb; border-radius:10px; font-size:14px; }
  .notice { display:none; background:#fef2f2; border:1px solid #fecaca; color:#991b1b; font-size:12px; border-radius:10px; padding:10px 12px; margin:0 0 12px; line-height:1.5; }
  .notice.on { display:block; }
  .foot { margin-top:24px; text-align:center; font-size:12px; color:#9ca3af; line-height:1.7; }
  .foot .name { color:#374151; font-weight:700; }
  .orderform { display:flex; flex-direction:column; gap:10px; margin-top:18px; border-top:1px dashed #e5e7eb; padding-top:18px; }
  .orderform .label { margin:0; }
  .orderform input { width:100%; box-sizing:border-box; padding:10px 12px; border:1px solid #e5e7eb; border-radius:10px; font-size:14px; background:#fafaf9; }
  .orderform input:focus { outline:none; border-color:#f59e0b; }
  .orderform .grid2 { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
  .submitbtn { margin-top:6px; padding:13px 16px; border:none; border-radius:12px; background:#111827; color:#fbbf24; font-size:15px; font-weight:700; cursor:pointer; }
  .submitbtn:hover { background:#1f2937; }
  .success { text-align:center; padding:8px 0 4px; }
  .success .ref { font-size:15px; font-weight:800; color:#111827; margin:6px 0 2px; }
  .btnrow { display:flex; flex-direction:column; gap:10px; margin-top:16px; }
  .btn { display:block; text-align:center; padding:12px 16px; border-radius:12px; font-size:14px; font-weight:700; text-decoration:none; cursor:pointer; border:none; }
  .btn.primary { background:#fbbf24; color:#111827; }
  .btn.primary:hover { background:#fcd34d; }
  .btn.ghost { background:#fff; color:#374151; border:1px solid #e5e7eb; }
  .btn.ghost:hover { border-color:#f59e0b; }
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
<script>
(function () {
  var el = document.getElementById('pricing');
  if (!el) return;
  var d = JSON.parse(el.textContent);
  var BULK_MIN = 2500; // minimum order value (₹) for bulk / reseller tier

  function tier() {
    var t = document.querySelector('input[name="tier"]:checked');
    return t ? t.value : 'single';
  }
  function qty() {
    var q = parseInt(document.getElementById('qty').value, 10);
    return isNaN(q) || q < 1 ? 0 : q;
  }
  function fmt(n) { return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
  function syncOrderFields(isBulk, q) {
    var t = document.getElementById('orderTier');
    var v = document.getElementById('orderQty');
    if (t) t.value = isBulk ? 'bulk' : 'single';
    if (v) v.value = String(q > 0 ? q : 1);
  }

  window.updateEstimate = function () {
    var isBulk = tier() === 'bulk';
    var q = qty();
    var notice = document.getElementById('bulk-notice');
    var unitEl = document.getElementById('unit');
    var totalEl = document.getElementById('total');
    document.getElementById('tier-single').classList.toggle('sel', !isBulk);
    document.getElementById('tier-bulk').classList.toggle('sel', isBulk);
    syncOrderFields(isBulk, q);

    var unit = isBulk ? d.wholesale : d.retail;
    var min = isBulk ? (d.wholesaleMoq || 1) : d.retailMoq;
    var belowBulkMin = isBulk && unit != null && q > 0 && unit * q < BULK_MIN;
    if (belowBulkMin) {
      notice.textContent = 'Bulk orders have a minimum value of ' + fmt(BULK_MIN) +
        '. At ' + q + ' pcs your order is ' + fmt(unit * q) + ' — add more pieces or reply to the email and we will work it out.';
      notice.className = 'notice on';
    } else {
      notice.className = 'notice';
    }

    if (q < min || unit == null) {
      unitEl.textContent = unit == null ? 'On request' : fmt(unit);
      totalEl.textContent = 'Set quantity \u2265 ' + min;
      syncOrderFields(isBulk, q < min ? min : q);
      return;
    }
    unitEl.textContent = fmt(unit) + ' / pc';
    totalEl.textContent = fmt(unit * q);
  };

  document.getElementById('qty').addEventListener('input', updateEstimate);
  updateEstimate();

  var pid = ${JSON.stringify(productId)};
  window.submitOrder = function (ev) {
    ev.preventDefault();
    var f = ev.target;
    var btn = f.querySelector('.submitbtn');
    btn.disabled = true; btn.textContent = 'Submitting…';
    var body = {
      product_id: pid,
      buyer_name: f.buyer_name.value.trim(),
      contact_person: f.contact_person.value.trim(),
      phone: f.phone.value.trim(),
      email: f.email.value.trim(),
      address1: f.address1.value.trim(),
      address2: f.address2.value.trim(),
      city: f.city.value.trim(),
      state: f.state.value.trim(),
      postal_code: f.postal_code.value.trim(),
      gstin: f.gstin.value.trim(),
      tier: document.getElementById('orderTier').value,
      quantity: parseInt(document.getElementById('orderQty').value, 10) || 1,
    };
    fetch('./o', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
      .then(function (res) {
        if (!res.ok || !res.body.id) throw new Error(res.body.error || 'Submit failed');
        document.getElementById('orderform').style.display = 'none';
        var s = document.getElementById('order-success');
        s.style.display = 'block';
        document.getElementById('order-ref').textContent = res.body.reference;
        document.getElementById('pdf-link').href = './pdf?ref=' + encodeURIComponent(res.body.id);
        window.__estimateSummary = res.body.summary || '';
        var cp = document.getElementById('copy-summary');
        cp.onclick = function () {
          (navigator.clipboard ? navigator.clipboard.writeText(window.__estimateSummary) : Promise.reject())
            .catch(function () {});
          cp.textContent = 'Copied!';
          setTimeout(function () { cp.textContent = 'Copy Estimate Summary'; }, 2000);
        };
      })
      .catch(function (e) {
        btn.disabled = false; btn.textContent = 'Submit Order Estimate';
        alert(e && e.message ? e.message : 'Could not submit. Please try again.');
      });
    return false;
  };
})();
</script>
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

  const url = new URL(req.url);
  const segments = url.pathname.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";

  // …/product-page/o — buyer submits the order estimate form
  if (req.method === "POST" && last === "o") {
    try {
      const admin = createClient(
        Deno.env.get("SUPABASE_URL") ?? "",
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      );
      const input = await req.json().catch(() => ({})) as Record<string, unknown>;
      const productId = String(input.product_id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(productId)) {
        return new Response(JSON.stringify({ error: "Invalid product" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const str = (k: string, max: number): string => String(input[k] ?? "").trim().slice(0, max);
      const buyerName = str("buyer_name", 200);
      const phone = str("phone", 40);
      const email = str("email", 200);
      const address1 = str("address1", 300);
      const city = str("city", 120);
      const state = str("state", 120);
      const postal = str("postal_code", 20);
      if (!buyerName || !phone || !email || !address1 || !city || !state || !postal) {
        return new Response(JSON.stringify({ error: "Please fill all required fields" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const { data: prod } = await admin.from("products").select("name, price, wholesale_price, retail_moq").eq("id", productId).maybeSingle();
      if (!prod) return new Response(JSON.stringify({ error: "Product not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const tier = input.tier === "bulk" ? "bulk" : "single";
      const quantity = Math.max(1, Math.floor(Number(input.quantity) || 1));
      const unitPrice = tier === "bulk" ? (prod.wholesale_price as number | null) : (prod.price as number | null);
      const lineTotal = unitPrice != null ? unitPrice * quantity : null;
      const reference = `MGE-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const { data: created, error: insErr } = await admin
        .from("order_estimates")
        .insert({
          product_id: productId,
          buyer_name: buyerName,
          contact_person: str("contact_person", 200),
          phone, email,
          address1, city, state, postal_code: postal,
          address2: str("address2", 300),
          gstin: str("gstin", 40),
          tier, quantity, unit_price: unitPrice, line_total: lineTotal,
          reference,
        })
        .select("id, reference")
        .maybeSingle();
      if (insErr || !created) {
        return new Response(JSON.stringify({ error: "Could not save the order estimate" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const summary = [
        `Order Estimate ${created.reference} — ${BRAND_NAME}`,
        `Product: ${prod.name}`,
        `Tier: ${tier === "bulk" ? "Bulk / Reseller" : "Single Buyer"} × ${quantity}`,
        lineTotal != null ? `Estimate total: ₹${lineTotal.toLocaleString("en-IN")}` : "Estimate total: on request",
        `Buyer: ${buyerName} (${phone}, ${email})`,
        `Address: ${address1}${str("address2", 300) ? `, ${str("address2", 300)}` : ""}, ${city}, ${state} ${postal}`,
      ].join("\n");
      return new Response(
        JSON.stringify({ id: created.id, reference: created.reference, summary }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    } catch {
      return new Response(JSON.stringify({ error: "Could not submit" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
  }

  // …/product-page/pdf?ref=<id> — clean printable estimate PDF
  if (req.method === "GET" && last === "pdf") {
    try {
      const admin = createClient(
        Deno.env.get("SUPABASE_URL") ?? "",
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      );
      const ref = (url.searchParams.get("ref") ?? "").slice(0, 60);
      if (!/^[0-9a-f-]{36}$/i.test(ref)) return new Response("Not found", { status: 404 });
      const { data: est } = await admin
        .from("order_estimates")
        .select("*, products(name, sku)")
        .eq("id", ref)
        .maybeSingle();
      if (!est) return new Response("Not found", { status: 404 });
      const row = est as Record<string, unknown> & { products: { name: string; sku: string } | { name: string; sku: string }[] | null };
      const prodRaw = row.products;
      const prod = Array.isArray(prodRaw) ? prodRaw[0] : prodRaw;
      const money = (n: number): string => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
      const lineTotal = row.line_total != null ? money(Number(row.line_total)) : "On request";
      const print = `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(ESTIMATE_LABEL)} ${esc(String(row.reference))}</title>
<style>
  body { font-family: ui-sans-serif, system-ui, Arial, sans-serif; color:#111827; margin:32px; }
  h1 { font-size:20px; margin:0 0 2px; }
  .sub { color:#6b7280; font-size:12px; margin:0 0 20px; }
  h2 { font-size:13px; text-transform:uppercase; letter-spacing:.08em; color:#92400e; margin:18px 0 6px; }
  table { width:100%; border-collapse:collapse; font-size:13px; }
  td, th { text-align:left; padding:6px 4px; border-bottom:1px solid #e5e7eb; }
  th { font-size:11px; text-transform:uppercase; color:#6b7280; }
  .total td { font-weight:800; border-top:2px solid #111827; }
  .pay { font-size:12px; color:#4b5563; line-height:1.7; background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:12px 14px; margin-top:18px; }
  .sig { margin-top:28px; font-size:12px; color:#374151; line-height:1.6; }
  @media print { .hint { display:none; } }
</style></head><body>
  <h1>${esc(ESTIMATE_LABEL)}</h1>
  <p class="sub">${esc(BRAND_NAME)} · Reference ${esc(String(row.reference))} · ${new Date(String(row.created_at)).toLocaleDateString("en-IN")}</p>
  <h2>Buyer details</h2>
  <table>
    <tr><td>${esc(String(row.buyer_name))}</td><td>${esc(String(row.contact_person || ""))}</td></tr>
    <tr><td>${esc(String(row.phone))}</td><td>${esc(String(row.email))}</td></tr>
    <tr><td colspan="2">${esc([row.address1, row.address2, row.city, row.state, row.postal_code].filter(Boolean).join(", "))}</td></tr>
    ${row.gstin ? `<tr><td colspan="2">GSTIN: ${esc(String(row.gstin))}</td></tr>` : ""}
  </table>
  <h2>Items</h2>
  <table>
    <tr><th>Item</th><th>Tier</th><th>Qty</th><th>Unit (₹)</th><th>Line total (₹)</th></tr>
    <tr>
      <td>${esc(prod ? `${prod.name}${prod.sku ? ` [${prod.sku}]` : ""}` : "Product")}</td>
      <td>${row.tier === "bulk" ? "Bulk / Reseller" : "Single Buyer"}</td>
      <td>${row.quantity}</td>
      <td>${row.unit_price != null ? money(Number(row.unit_price)) : "—"}</td>
      <td>${lineTotal}</td>
    </tr>
    <tr class="total"><td colspan="4">Estimate total</td><td>${lineTotal}</td></tr>
  </table>
  <div class="pay"><strong>Payment (manual):</strong> After you confirm, we share payment details on WhatsApp or email. No online payment is taken on this page. To proceed, reply to the email you received or message us with reference <strong>${esc(String(row.reference))}</strong>.</div>
  <div class="sig">Manjit Singh<br/>${esc(BRAND_NAME)}<br/>YouTube Creator | Manjit Blogger</div>
  <p class="hint" style="font-size:11px;color:#9ca3af;">Use your browser's Print → Save as PDF to download this estimate.</p>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 300); };</script>
</body></html>`;
      return new Response(print, { headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8" } });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  }

  if (req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Use GET" }), { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const url = new URL(req.url);
    const segments = segments2;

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
      ? `<img src="${esc(row.photo_url)}" alt="${esc(row.name)}" loading="lazy" decoding="async" />`
      : "";

    const hasSingle = row.price != null;
    const hasBulk = row.wholesale_price != null;
    const bulkMoq = row.wholesale_moq ?? null;
    const retailMoq = row.retail_moq > 0 ? row.retail_moq : 1;

    const estimateRows: string[] = [];
    if (!hasSingle && !hasBulk) {
      estimateRows.push(`<div class="row"><span class="k">Price</span><span class="v">On request</span></div>`);
    }
    const estimateHtml = estimateRows.length > 0
      ? `<div class="rows">${estimateRows.join("")}</div>`
      : `<div class="tiers">
          ${hasSingle ? `<label class="tier sel" id="tier-single"><input type="radio" name="tier" value="single" checked onchange="updateEstimate()" /><span class="tname">Single Buyer</span><span class="tprice">${rupees(row.price!)} / pc (min ${retailMoq})</span></label>` : ""}
          ${hasBulk ? `<label class="tier" id="tier-bulk"><input type="radio" name="tier" value="bulk" onchange="updateEstimate()" /><span class="tname">Seller / Reseller</span><span class="tprice">${rupees(row.wholesale_price!)} / pc${bulkMoq ? ` (min ${bulkMoq})` : ""}</span></label>` : ""}
        </div>
        <div class="qty">
          <label for="qty" style="font-size:12px;color:#6b7280;font-weight:600;">Quantity (pcs)</label>
          <input id="qty" type="number" min="${retailMoq}" value="${retailMoq}" oninput="updateEstimate()" />
        </div>
        <div class="notice" id="bulk-notice"></div>
        <div class="rows">
          <div class="row"><span class="k">Unit price</span><span class="v" id="unit">—</span></div>
          ${row.mrp != null ? `<div class="row"><span class="k">MRP</span><span class="v">${rupees(row.mrp)}</span></div>` : ""}
          <div class="row total"><span class="k">${esc(ESTIMATE_LABEL)}</span><span class="v" id="total">—</span></div>
        </div>`;

    const pricingData = (hasSingle || hasBulk)
      ? JSON.stringify({
          retail: row.price,
          wholesale: row.wholesale_price,
          retailMoq,
          wholesaleMoq: bulkMoq,
        }).replace(/</g, "\\u003c")
      : "";

    const orderForm = (hasSingle || hasBulk)
      ? `<form class="orderform" id="orderform" onsubmit="return submitOrder(event)">
          <p class="label">${esc(ESTIMATE_LABEL)} — delivery details</p>
          <input name="buyer_name" required placeholder="Full Name / Company Name *" />
          <input name="contact_person" placeholder="Contact Person" />
          <div class="grid2">
            <input name="phone" required placeholder="Phone Number *" />
            <input name="email" type="email" required placeholder="Email Address *" />
          </div>
          <input name="address1" required placeholder="Address Line 1 (House / Street) *" />
          <input name="address2" placeholder="Address Line 2 (Area / Landmark)" />
          <div class="grid2">
            <input name="city" required placeholder="City *" />
            <input name="state" required placeholder="State / Province *" />
          </div>
          <div class="grid2">
            <input name="postal_code" required placeholder="Postal / PIN *" />
            <input name="gstin" placeholder="GSTIN / Tax ID (Optional)" />
          </div>
          <input type="hidden" name="tier" id="orderTier" value="single" />
          <input type="hidden" name="quantity" id="orderQty" value="${retailMoq}" />
          <button type="submit" class="submitbtn">Submit Order Estimate</button>
          <p class="muted" style="margin-top:0;">No online payment — we confirm manually on WhatsApp or email after you submit.</p>
        </form>
        <div id="order-success" style="display:none;" class="success">
          <p class="label">${esc(ESTIMATE_LABEL)} submitted</p>
          <p class="ref" id="order-ref"></p>
          <p class="muted">Save this reference. Download the PDF below and share it on WhatsApp or email to confirm your order.</p>
          <div class="btnrow">
            <a class="btn primary" id="pdf-link" download>Download Order Estimate PDF</a>
            <button class="btn ghost" id="copy-summary">Copy Estimate Summary</button>
          </div>
        </div>`
      : "";

    const html = page(
      row.name,
      `${photo}<div class="pad">
        ${categoryName ? `<p class="cat">${esc(categoryName)}</p>` : ""}
        <h1>${esc(row.name)}</h1>
        ${row.description ? `<p class="desc">${esc(row.description)}</p>` : ""}
        <div class="estimate">
          <p class="label">${esc(ESTIMATE_LABEL)}</p>
          ${estimateHtml}
          <p class="muted">To confirm this ${esc(ESTIMATE_LABEL.toLowerCase())}, reply to the email you received — we will share the final amount for your quantity.</p>
          ${orderForm}
        </div>
        <div class="foot"><span class="name">Manjit Singh</span><br/>${esc(BRAND_NAME)}<br/>YouTube Creator | Manjit Blogger</div>
      </div>`,
      pricingData,
      productId,
    );

    return new Response(html, { headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8" } });
  } catch {
    return notFound();
  }
});
