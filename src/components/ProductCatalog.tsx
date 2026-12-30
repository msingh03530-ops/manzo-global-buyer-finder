import { useCallback, useEffect, useState } from 'react';
import { Package, Plus, Pencil, Trash2, Loader2, FolderPlus, Tag, Check, X, AlertTriangle, Link2, Camera, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  fetchCategories,
  fetchProducts,
  productPageUrl,
  type CatalogCategory,
  type CatalogProduct,
} from '@/lib/catalog';

type Draft =
  | { kind: 'category'; id: string | null; name: string; keywords: string }
  | { kind: 'product'; id: string | null; category_id: string; name: string; description: string; price: string; purchase_price: string; photo_url: string }
  | null;

export default function ProductCatalog() {
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(null);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cats, prods] = await Promise.all([fetchCategories(), fetchProducts()]);
      setCategories(cats);
      setProducts(prods);
    } catch {
      setError('Could not load your catalog. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const openNewCategory = () => setDraft({ kind: 'category', id: null, name: '', keywords: '' });
  const openEditCategory = (c: CatalogCategory) =>
    setDraft({ kind: 'category', id: c.id, name: c.name, keywords: c.keywords });
  const openNewProduct = (category_id: string) =>
    setDraft({ kind: 'product', id: null, category_id, name: '', description: '', price: '', purchase_price: '', photo_url: '' });
  const openEditProduct = (p: CatalogProduct) =>
    setDraft({
      kind: 'product',
      id: p.id,
      category_id: p.category_id,
      name: p.name,
      description: p.description,
      price: p.price == null ? '' : String(p.price),
      purchase_price: p.purchase_price == null ? '' : String(p.purchase_price),
      photo_url: p.photo_url ?? '',
    });

  const saveDraft = async () => {
    if (!draft || saving) return;
    setError(null);
    setSaving(true);
    try {
      if (draft.kind === 'category') {
        const name = draft.name.trim();
        if (!name) { setError('Give the category a name.'); return; }
        const payload = { name, keywords: draft.keywords.trim() };
        if (draft.id) {
          const { error: err } = await supabaseUpdateCategory(draft.id, payload);
          if (err) throw new Error(err.message);
          setCategories((prev) => prev.map((c) => (c.id === draft.id ? { ...c, ...payload } : c)));
        } else {
          const { data, error: err } = await supabaseInsertCategory(payload);
          if (err) throw new Error(err.message);
          if (data) setCategories((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
        }
      } else {
        const name = draft.name.trim();
        if (!name) { setError('Give the product a name.'); return; }
        const priceRaw = draft.price.trim();
        const price = priceRaw ? Number(priceRaw) : null;
        if (priceRaw && (price == null || !Number.isFinite(price) || price < 0)) {
          setError('Selling price must be a positive number (or left empty).');
          return;
        }
        const ppRaw = draft.purchase_price.trim();
        const purchasePrice = ppRaw ? Number(ppRaw) : null;
        if (ppRaw && (purchasePrice == null || !Number.isFinite(purchasePrice) || purchasePrice < 0)) {
          setError('Purchase price must be a positive number (or left empty).');
          return;
        }
        const payload = {
          category_id: draft.category_id,
          name,
          description: draft.description.trim(),
          price,
          purchase_price: purchasePrice,
          photo_url: draft.photo_url.trim(),
        };
        if (draft.id) {
          const { error: err } = await supabaseUpdateProduct(draft.id, payload);
          if (err) throw new Error(err.message);
          setProducts((prev) => prev.map((p) => (p.id === draft.id ? { ...p, ...payload } : p)));
        } else {
          const { data, error: err } = await supabaseInsertProduct(payload);
          if (err) throw new Error(err.message);
          if (data) setProducts((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
        }
      }
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const removeCategory = async (c: CatalogCategory) => {
    if (!window.confirm(`Delete "${c.name}" and its products? This cannot be undone.`)) return;
    setError(null);
    const { error: err } = await supabaseDeleteCategory(c.id);
    if (err) { setError('Could not delete this category. Please try again.'); return; }
    setCategories((prev) => prev.filter((x) => x.id !== c.id));
    setProducts((prev) => prev.filter((p) => p.category_id !== c.id));
  };

  const removeProduct = async (p: CatalogProduct) => {
    if (!window.confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
    setError(null);
    const { error: err } = await supabaseDeleteProduct(p.id);
    if (err) { setError('Could not delete this product. Please try again.'); return; }
    setProducts((prev) => prev.filter((x) => x.id !== p.id));
  };

  const copyProductLink = async (p: CatalogProduct) => {
    const url = productPageUrl(p.id);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(p.id);
    setTimeout(() => setCopiedId((cur) => (cur === p.id ? null : cur)), 2000);
  };

  const pickPhoto = (file: File | null) => {
    if (!file || draft?.kind !== 'product') return;
    if (file.size > 400 * 1024) {
      setError('Photo is too large — pick an image under 400 KB, or paste a URL instead.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setDraft((cur) => (cur?.kind === 'product' ? { ...cur, photo_url: String(reader.result) } : cur));
      setError(null);
    };
    reader.onerror = () => setError('Could not read that photo file.');
    reader.readAsDataURL(file);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-gray-500 gap-3">
        <Loader2 size={20} className="animate-spin" />
        <span className="text-sm">Loading your catalog…</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Product Catalog</h1>
          <p className="text-sm text-gray-500 mt-1">
            Your own products and categories. Outreach emails quote this catalog when a buyer's line of business fits.
          </p>
        </div>
        <button
          onClick={openNewCategory}
          className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 active:scale-[0.98] rounded-xl transition-all"
        >
          <FolderPlus size={15} /> New Category
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {categories.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-20 flex flex-col items-center text-center px-6">
          <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-yellow-50 text-yellow-500 mb-4">
            <Package size={26} />
          </span>
          <h3 className="font-semibold text-gray-900">Your catalog is empty</h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md">
            Start by adding a category (for example "Chargers" or "LED Lighting"), then add the products you sell under it.
          </p>
          <button
            onClick={openNewCategory}
            className="mt-4 flex items-center gap-2 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-5 py-2 rounded-xl transition-colors"
          >
            <Plus size={14} /> Add your first category
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {categories.map((c) => {
            const items = products.filter((p) => p.category_id === c.id);
            return (
              <section key={c.id} className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
                <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 bg-gray-50/60">
                  <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-yellow-100 text-yellow-700 shrink-0">
                    <Tag size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-bold text-gray-900 truncate">{c.name}</h2>
                    {c.keywords && (
                      <p className="text-[11px] text-gray-400 truncate">Matches: {c.keywords}</p>
                    )}
                  </div>
                  <button
                    onClick={() => openEditCategory(c)}
                    className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-gray-900 transition-colors"
                    aria-label={`Edit category ${c.name}`}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => void removeCategory(c)}
                    className="p-2 rounded-lg hover:bg-red-50 text-gray-500 hover:text-red-600 transition-colors"
                    aria-label={`Delete category ${c.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="px-5 py-4 flex flex-col gap-2">
                  {items.length === 0 ? (
                    <p className="text-sm text-gray-400">No products in this category yet.</p>
                  ) : (
                    items.map((p) => (
                      <div key={p.id} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                        {p.photo_url ? (
                          <img src={p.photo_url} alt="" className="w-10 h-10 rounded-lg object-cover border border-gray-100 shrink-0" />
                        ) : (
                          <span className="flex items-center justify-center w-10 h-10 rounded-lg bg-gray-50 text-gray-300 shrink-0">
                            <Package size={16} />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-gray-900 truncate">{p.name}</p>
                          {p.description && <p className="text-xs text-gray-500 truncate">{p.description}</p>}
                          <div className="flex items-center gap-2 mt-0.5">
                            <button
                              onClick={() => void copyProductLink(p)}
                              className="flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:text-sky-800 transition-colors"
                              title="Copy the public product link"
                            >
                              <Link2 size={11} /> {copiedId === p.id ? 'Link copied!' : 'Copy Link'}
                            </button>
                            {p.purchase_price != null && (
                              <span className="flex items-center gap-1 text-[11px] text-gray-400" title="Only you can see this">
                                <Lock size={10} /> internal cost {p.currency} {p.purchase_price}
                              </span>
                            )}
                          </div>
                        </div>
                        {p.price != null && (
                          <span className="text-xs font-semibold text-gray-700 shrink-0">
                            {p.currency} {p.price}
                          </span>
                        )}
                        <button
                          onClick={() => openEditProduct(p)}
                          className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-900 transition-colors shrink-0"
                          aria-label={`Edit product ${p.name}`}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={() => void removeProduct(p)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-600 transition-colors shrink-0"
                          aria-label={`Delete product ${p.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))
                  )}
                  <button
                    onClick={() => openNewProduct(c.id)}
                    className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-yellow-700 hover:text-gray-900 transition-colors self-start"
                  >
                    <Plus size={13} /> Add product
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {draft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setDraft(null)} />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-900">
                {draft.id ? 'Edit' : 'New'} {draft.kind === 'category' ? 'Category' : 'Product'}
              </h3>
              <button onClick={() => setDraft(null)} className="p-2 rounded-full hover:bg-gray-100 text-gray-500" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {draft.kind === 'category' ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Category name</span>
                  <input
                    autoFocus
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="e.g. Chargers & Adapters"
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                    Matching keywords (comma-separated, optional)
                  </span>
                  <input
                    value={draft.keywords}
                    onChange={(e) => setDraft({ ...draft, keywords: e.target.value })}
                    placeholder="e.g. charger, adapter, power, usb"
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                  />
                </label>
              </>
            ) : (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Product name</span>
                  <input
                    autoFocus
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="e.g. 65W USB-C Fast Charger"
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Description (optional)</span>
                  <textarea
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    rows={3}
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all resize-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Selling price (optional)</span>
                  <input
                    value={draft.price}
                    onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                    inputMode="decimal"
                    placeholder="e.g. 12.50"
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                    <Lock size={11} /> Purchase price (internal — never shown to buyers)
                  </span>
                  <input
                    value={draft.purchase_price}
                    onChange={(e) => setDraft({ ...draft, purchase_price: e.target.value })}
                    inputMode="decimal"
                    placeholder="e.g. 7.00"
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                  />
                </label>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Photo (optional)</span>
                  <div className="flex items-center gap-2">
                    {draft.photo_url ? (
                      <img src={draft.photo_url} alt="" className="w-12 h-12 rounded-lg object-cover border border-gray-100 shrink-0" />
                    ) : (
                      <span className="flex items-center justify-center w-12 h-12 rounded-lg bg-gray-50 text-gray-300 shrink-0">
                        <Camera size={18} />
                      </span>
                    )}
                    <input
                      value={draft.photo_url.startsWith('data:') ? '' : draft.photo_url}
                      onChange={(e) => setDraft({ ...draft, photo_url: e.target.value })}
                      placeholder="Paste a photo URL…"
                      className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                    />
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 rounded-xl px-3 py-2.5 hover:border-yellow-400 cursor-pointer transition-colors shrink-0">
                      Upload
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0] ?? null)} />
                    </label>
                  </div>
                  {draft.photo_url.startsWith('data:') && (
                    <button
                      onClick={() => setDraft({ ...draft, photo_url: '' })}
                      className="text-[11px] text-red-500 hover:text-red-700 self-start"
                    >
                      Remove uploaded photo
                    </button>
                  )}
                </div>
              </>
            )}

            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setDraft(null)}
                className="px-4 py-2.5 text-sm font-semibold text-gray-600 bg-white border border-gray-200 rounded-xl hover:border-yellow-400 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => void saveDraft()}
                disabled={saving}
                className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 rounded-xl transition-colors disabled:opacity-50"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function supabaseInsertCategory(payload: { name: string; keywords: string }) {
  return supabase.from('product_categories').insert(payload).select('*').maybeSingle();
}
function supabaseUpdateCategory(id: string, payload: { name: string; keywords: string }) {
  return supabase.from('product_categories').update(payload).eq('id', id);
}
function supabaseDeleteCategory(id: string) {
  return supabase.from('product_categories').delete().eq('id', id);
}
function supabaseInsertProduct(payload: { category_id: string; name: string; description: string; price: number | null; purchase_price: number | null; photo_url: string }) {
  return supabase.from('products').insert(payload).select('id, category_id, name, description, price, currency, photo_url, purchase_price, created_at').maybeSingle();
}
function supabaseUpdateProduct(id: string, payload: { category_id: string; name: string; description: string; price: number | null; purchase_price: number | null; photo_url: string }) {
  return supabase.from('products').update(payload).eq('id', id);
}
function supabaseDeleteProduct(id: string) {
  return supabase.from('products').delete().eq('id', id);
}
