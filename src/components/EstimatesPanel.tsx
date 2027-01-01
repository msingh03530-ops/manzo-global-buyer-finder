import { useCallback, useEffect, useState } from 'react';
import { FileText, Loader2, Download, Copy, Check, RefreshCw, Package, Eye, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface EstimateRow {
  id: string;
  reference: string;
  buyer_name: string;
  contact_person: string;
  phone: string;
  email: string;
  address1: string;
  address2: string;
  city: string;
  state: string;
  postal_code: string;
  gstin: string;
  tier: 'single' | 'bulk';
  quantity: number;
  unit_price: number | null;
  line_total: number | null;
  status: 'submitted' | 'received' | 'reviewed';
  created_at: string;
  products: { name: string; sku: string; photo_url: string } | { name: string; sku: string; photo_url: string }[] | null;
}

const FN_BASE = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/product-page`;

export default function EstimatesPanel() {
  const [rows, setRows] = useState<EstimateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<EstimateRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('order_estimates')
      .select('id, reference, buyer_name, contact_person, phone, email, address1, address2, city, state, postal_code, gstin, tier, quantity, unit_price, line_total, status, created_at, products(name, sku, photo_url)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (err) {
      setError('Could not load order estimates. Please try again.');
    } else {
      setRows((data ?? []) as unknown as EstimateRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const setStatus = async (id: string, status: EstimateRow['status']) => {
    const { error: err } = await supabase.from('order_estimates').update({ status }).eq('id', id);
    if (err) { setError('Could not update the status. Please try again.'); return; }
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  };

  const summaryOf = (r: EstimateRow): string => {
    const prod = Array.isArray(r.products) ? r.products[0] : r.products;
    const money = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
    return [
      `Order Estimate ${r.reference} — Manzo Global Enterprise`,
      `Product: ${prod ? `${prod.name}${prod.sku ? ` [${prod.sku}]` : ''}` : '—'}`,
      `Tier: ${r.tier === 'bulk' ? 'Bulk / Reseller' : 'Single Buyer'} × ${r.quantity}`,
      r.line_total != null ? `Estimate total: ${money(Number(r.line_total))}` : 'Estimate total: on request',
      `Buyer: ${r.buyer_name}${r.contact_person ? ` (${r.contact_person})` : ''}`,
      `Contact: ${r.phone}, ${r.email}`,
      `Address: ${[r.address1, r.address2, r.city, r.state, r.postal_code].filter(Boolean).join(', ')}`,
      r.gstin ? `GSTIN: ${r.gstin}` : '',
      `Reference: ${r.reference} · ${new Date(r.created_at).toLocaleDateString('en-IN')}`,
    ].filter(Boolean).join('\n');
  };

  const copySummary = async (r: EstimateRow) => {
    const text = summaryOf(r);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(r.id);
    setTimeout(() => setCopiedId((cur) => (cur === r.id ? null : cur)), 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-gray-500 gap-3">
        <Loader2 size={20} className="animate-spin" />
        <span className="text-sm">Loading order estimates…</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Order Estimates</h1>
          <p className="text-sm text-gray-500 mt-1">
            Every order submitted from your buyer links. Download the PDF, copy a WhatsApp-ready summary, or mark as received/reviewed.
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:border-yellow-400 rounded-xl transition-colors"
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">{error}</div>
      )}

      {rows.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-20 flex flex-col items-center text-center px-6">
          <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-yellow-50 text-yellow-500 mb-4">
            <FileText size={26} />
          </span>
          <h3 className="font-semibold text-gray-900">No order estimates yet</h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md">
            When a buyer fills the order form on your product link and taps "Submit Order Estimate", it appears here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((r) => {
            const prod = Array.isArray(r.products) ? r.products[0] : r.products;
            return (
              <div key={r.id} className="glass rounded-2xl p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-start gap-3">
                  <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-yellow-100 text-yellow-700 shrink-0">
                    <Package size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-gray-900">{r.reference}</p>
                      <span className={`text-[10px] font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 border ${
                        r.status === 'submitted' ? 'text-sky-700 bg-sky-50 border-sky-200'
                        : r.status === 'received' ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                        : 'text-gray-600 bg-gray-50 border-gray-200'
                      }`}>{r.status}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
                        {r.tier === 'bulk' ? 'Bulk' : 'Single'}
                      </span>
                    </div>
                    <p className="text-sm text-gray-900 mt-1">{prod ? `${prod.name}${prod.sku ? ` · ${prod.sku}` : ''}` : '—'}</p>
                    <p className="text-xs text-gray-500">
                      {r.buyer_name}{r.contact_person ? ` · ${r.contact_person}` : ''} · {r.phone} · {r.email}
                    </p>
                    <p className="text-xs text-gray-400">
                      {[r.address1, r.address2, r.city, r.state, r.postal_code].filter(Boolean).join(', ')}
                      {r.gstin ? ` · GSTIN ${r.gstin}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-gray-900">
                      {r.line_total != null ? `₹ ${Number(r.line_total).toLocaleString('en-IN')}` : 'On request'}
                    </p>
                    <p className="text-[11px] text-gray-400">{r.quantity} pcs{r.unit_price != null ? ` × ₹ ${r.unit_price}` : ''}</p>
                    <p className="text-[11px] text-gray-400">{new Date(r.created_at).toLocaleDateString('en-IN')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setPreview(r)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:border-yellow-400 px-3 py-2 rounded-xl transition-colors"
                  >
                    <Eye size={13} /> Preview
                  </button>
                  <a
                    href={`${FN_BASE}/pdf?ref=${r.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-3 py-2 rounded-xl transition-colors"
                  >
                    <Download size={13} /> View / Download PDF
                  </a>
                  <button
                    onClick={() => void copySummary(r)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:border-yellow-400 px-3 py-2 rounded-xl transition-colors"
                  >
                    {copiedId === r.id ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    {copiedId === r.id ? 'Copied!' : 'Copy Estimate Summary'}
                  </button>
                  <div className="flex items-center gap-1 ml-auto">
                    <button
                      onClick={() => void setStatus(r.id, 'received')}
                      disabled={r.status !== 'submitted'}
                      className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-3 py-2 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Mark Received
                    </button>
                    <button
                      onClick={() => void setStatus(r.id, 'reviewed')}
                      disabled={r.status === 'reviewed'}
                      className="text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:border-yellow-400 px-3 py-2 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Mark Reviewed
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {preview && (() => {
        const prod = Array.isArray(preview.products) ? preview.products[0] : preview.products;
        const money = (n: number) => `₹ ${Number(n).toLocaleString('en-IN')}`;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setPreview(null)} />
            <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
                <h3 className="font-bold text-gray-900">Order Estimate — Preview</h3>
                <button onClick={() => setPreview(null)} className="p-2 rounded-full hover:bg-gray-100 text-gray-500" aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <div className="p-5 flex flex-col gap-4 text-sm">
                <div className="text-center">
                  <p className="text-lg font-extrabold tracking-tight text-gray-900">Order Estimate</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Non-tax estimate · {preview.reference} · {new Date(preview.created_at).toLocaleDateString('en-IN')}
                  </p>
                </div>

                <div className="flex gap-3 items-center bg-gray-50 border border-gray-100 rounded-xl p-3">
                  {prod?.photo_url ? (
                    <img src={prod.photo_url} alt="" loading="lazy" decoding="async" className="w-16 h-16 rounded-lg object-cover border border-gray-100 shrink-0" />
                  ) : (
                    <span className="flex items-center justify-center w-16 h-16 rounded-lg bg-gray-100 text-gray-300 shrink-0">
                      <Package size={22} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900 truncate">{prod?.name ?? '—'}</p>
                    {prod?.sku && <p className="text-xs text-gray-400">SKU: {prod.sku}</p>}
                    <p className="text-xs text-gray-500">
                      {preview.tier === 'bulk' ? 'Bulk / Reseller' : 'Single Buyer'} · {preview.quantity} pcs
                    </p>
                  </div>
                </div>

                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-400 uppercase tracking-wide text-[10px]">
                      <th className="text-left py-1.5 font-semibold">Item</th>
                      <th className="text-right py-1.5 font-semibold">Qty</th>
                      <th className="text-right py-1.5 font-semibold">Unit ₹</th>
                      <th className="text-right py-1.5 font-semibold">Total ₹</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-gray-100">
                      <td className="py-2">{prod?.name ?? '—'}{prod?.sku ? ` [${prod.sku}]` : ''}</td>
                      <td className="py-2 text-right">{preview.quantity}</td>
                      <td className="py-2 text-right">{preview.unit_price != null ? money(preview.unit_price) : '—'}</td>
                      <td className="py-2 text-right font-semibold">{preview.line_total != null ? money(preview.line_total) : 'On request'}</td>
                    </tr>
                    <tr className="border-t-2 border-gray-200">
                      <td className="py-2 font-bold" colSpan={3}>Estimate total (payable)</td>
                      <td className="py-2 text-right font-extrabold">{preview.line_total != null ? money(preview.line_total) : 'On request'}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 text-xs text-gray-600 leading-relaxed">
                  <p className="font-bold text-gray-900">{preview.buyer_name}{preview.contact_person ? ` · ${preview.contact_person}` : ''}</p>
                  <p>{preview.phone} · {preview.email}</p>
                  <p>{[preview.address1, preview.address2, preview.city, preview.state, preview.postal_code].filter(Boolean).join(', ')}</p>
                  {preview.gstin && <p>GSTIN: {preview.gstin}</p>}
                </div>

                <p className="text-[11px] text-gray-400 leading-relaxed">
                  Payment is confirmed manually on WhatsApp or email after both sides agree — no online payment is taken on this estimate.
                </p>

                <div className="text-center text-xs text-gray-500 leading-relaxed border-t border-gray-100 pt-3">
                  <p className="font-bold text-gray-900">Manjit Singh</p>
                  <p>Manzo Global Enterprise</p>
                  <p>YouTube Creator | Manjit Blogger</p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <a
                    href={`${FN_BASE}/pdf?ref=${preview.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 flex items-center justify-center gap-1.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-4 py-2.5 rounded-xl transition-colors"
                  >
                    <Download size={15} /> Download PDF
                  </a>
                  <button
                    onClick={() => void copySummary(preview)}
                    className="flex-1 flex items-center justify-center gap-1.5 text-sm font-semibold text-gray-600 bg-white border border-gray-200 hover:border-yellow-400 px-4 py-2.5 rounded-xl transition-colors"
                  >
                    {copiedId === preview.id ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
                    {copiedId === preview.id ? 'Copied!' : 'Copy Estimate Summary'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
