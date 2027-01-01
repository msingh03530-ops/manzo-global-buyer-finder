import { useCallback, useEffect, useState } from 'react';
import { Package, Plus, Pencil, Trash2, Loader2, FolderPlus, Tag, Check, X, AlertTriangle, Link2, Camera, Lock, RefreshCw, Wand2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { CatalogSkeleton } from '@/components/Skeleton';
import {
  fetchCategories,
  fetchProducts,
  productPageUrl,
  type CatalogCategory,
  type CatalogProduct,
} from '@/lib/catalog';

type Draft =
  | { kind: 'category'; id: string | null; name: string; keywords: string }
  | {
      kind: 'product';
      id: string | null;
      category_id: string;
      name: string;
      sku: string;
      skuAutoFilled: boolean;
      description: string;
      price: string;
      mrp: string;
      wholesale_price: string;
      stock_quantity: string;
      retail_moq: string;
      wholesale_moq: string;
      status: 'published' | 'draft';
      photo_url: string;
      purchase_price: string;
    }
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
    setDraft({
      kind: 'product',
      id: null,
      category_id,
      name: '',
      sku: '',
      skuAutoFilled: false,
      description: '',
      price: '',
      mrp: '',
      wholesale_price: '',
      stock_quantity: '',
      retail_moq: '1',
      wholesale_moq: '',
      status: 'published',
      photo_url: '',
      purchase_price: '',
    });
  const openEditProduct = (p: CatalogProduct) =>
    setDraft({
      kind: 'product',
      id: p.id,
      category_id: p.category_id,
      name: p.name,
      sku: p.sku ?? '',
      skuAutoFilled: false,
      description: p.description,
      price: p.price == null ? '' : String(p.price),
      mrp: p.mrp == null ? '' : String(p.mrp),
      wholesale_price: p.wholesale_price == null ? '' : String(p.wholesale_price),
      stock_quantity: String(p.stock_quantity ?? 0),
      retail_moq: String(p.retail_moq ?? 1),
      wholesale_moq: p.wholesale_moq == null ? '' : String(p.wholesale_moq),
      status: p.status === 'draft' ? 'draft' : 'published',
      photo_url: p.photo_url ?? '',
      purchase_price: p.purchase_price == null ? '' : String(p.purchase_price),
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
          if (err) throw new Error('Could not save this category. Please try again.');
          setCategories((prev) => prev.map((c) => (c.id === draft.id ? { ...c, ...payload } : c)));
        } else {
          const { data, error: err } = await supabaseInsertCategory(payload);
          if (err) throw new Error('Could not create this category. Please try again.');
          if (data) setCategories((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
        }
      } else {
        const name = draft.name.trim();
        if (!name) { setError('Give the product a name.'); return; }
        const num = (raw: string, label: string): number | null => {
          const t = raw.trim();
          if (!t) return null;
          const n = Number(t);
          if (!Number.isFinite(n) || n < 0) {
            setError(`${label} must be a positive number (or left empty).`);
            return Number.NaN;
          }
          return n;
        };
        const price = num(draft.price, 'Selling price');
        if (Number.isNaN(price)) return;
        const purchasePrice = num(draft.purchase_price, 'Purchase price');
        if (Number.isNaN(purchasePrice)) return;
        const mrp = num(draft.mrp, 'MRP');
        if (Number.isNaN(mrp)) return;
        const wholesalePrice = num(draft.wholesale_price, 'Wholesale price');
        if (Number.isNaN(wholesalePrice)) return;
        const int = (raw: string, label: string, fallback: number): number | null => {
          const t = raw.trim();
          if (!t) return fallback;
          const n = Number(t);
          if (!Number.isInteger(n) || n < 0) {
            setError(`${label} must be a whole number (0 or more).`);
            return null;
          }
          return n;
        };
        const stock = int(draft.stock_quantity, 'Stock quantity', 0);
        if (stock == null) return;
        const retailMoq = int(draft.retail_moq, 'Retail MOQ', 1);
        if (retailMoq == null) return;
        if (retailMoq < 1) { setError('Retail MOQ must be at least 1.'); return; }
        const wholesaleMoq = int(draft.wholesale_moq, 'Wholesale MOQ', 0);
        if (wholesaleMoq == null) return;
        const wholesaleMoqFinal = wholesaleMoq === 0 ? null : wholesaleMoq;
        if (wholesaleMoqFinal != null && wholesaleMoqFinal < 1) { setError('Wholesale MOQ must be at least 1.'); return; }
        const payload = {
          category_id: draft.category_id,
          name,
          sku: draft.sku.trim(),
          description: draft.description.trim(),
          price,
          mrp,
          wholesale_price: wholesalePrice,
          stock_quantity: stock,
          retail_moq: retailMoq,
          wholesale_moq: wholesaleMoqFinal,
          status: draft.status,
          photo_url: draft.photo_url.trim(),
          purchase_price: purchasePrice,
        };
        if (draft.id) {
          const { error: err } = await supabaseUpdateProduct(draft.id, payload);
          if (err) throw new Error('Could not save this product. Please try again.');
          setProducts((prev) => prev.map((p) => (p.id === draft.id ? { ...p, ...payload } : p)));
        } else {
          const { data, error: err } = await supabaseInsertProduct(payload);
          if (err) throw new Error('Could not create this product. Please try again.');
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

  // Auto-generate a unique SKU from the product name; the seller can always
  // edit it. Uniqueness is checked against the loaded catalog.
  const makeSku = (name: string): string => {
    const base = (name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 3) || 'MGE');
    let candidate = '';
    do {
      const rand = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6).padEnd(6, '0');
      candidate = `${base}-${rand}`;
    } while (products.some((p) => p.sku === candidate));
    return candidate;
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
      <div className="flex flex-col gap-6">
        <CatalogSkeleton sections={3} />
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
                          <img src={p.photo_url} alt="" loading="lazy" decoding="async" className="w-10 h-10 rounded-lg object-cover border border-gray-100 shrink-0" />
                        ) : (
                          <span className="flex items-center justify-center w-10 h-10 rounded-lg bg-gray-50 text-gray-300 shrink-0">
                            <Package size={16} />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-gray-900 truncate">{p.name}</p>
                            {p.status === 'draft' && (
                              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">Draft</span>
                            )}
                          </div>
                          {p.description && <p className="text-xs text-gray-500 truncate">{p.description}</p>}
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <button
                              onClick={() => void copyProductLink(p)}
                              className="flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:text-sky-800 transition-colors"
                              title="Copy the public product link"
                            >
                              <Link2 size={11} /> {copiedId === p.id ? 'Link copied!' : 'Copy Link'}
                            </button>
                            {p.purchase_price != null && (
                              <span className="flex items-center gap-1 text-[11px] text-gray-400" title="Only you can see this">
                                <Lock size={10} /> internal cost ₹ {p.purchase_price}
                              </span>
                            )}
                            {p.wholesale_price != null && (
                              <span className="text-[11px] text-gray-400">wholesale ₹ {p.wholesale_price}</span>
                            )}
                            {p.mrp != null && (
                              <span className="text-[11px] text-gray-400">MRP ₹ {p.mrp}</span>
                            )}
                            <span className="text-[11px] text-gray-400">stock {p.stock_quantity ?? 0}</span>
                            {p.retail_moq > 1 && <span className="text-[11px] text-gray-400">retail MOQ {p.retail_moq}</span>}
                            {p.wholesale_moq != null && <span className="text-[11px] text-gray-400">wholesale MOQ {p.wholesale_moq}</span>}
                          </div>
                        </div>
                        {p.price != null && (
                          <span className="text-xs font-semibold text-gray-700 shrink-0">
                            ₹ {p.price}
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
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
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
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Product name *</span>
                  <input
                    autoFocus
                    value={draft.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      setDraft((cur) => {
                        if (cur?.kind !== 'product') return cur;
                        // Auto-fill the SKU from the first typed characters of
                        // the name; the seller can always edit or regenerate.
                        const sku = !cur.skuAutoFilled && !cur.sku.trim() && name.trim()
                          ? makeSku(name)
                          : cur.sku;
                        return { ...cur, name, sku, skuAutoFilled: name.trim().length > 0 };
                      });
                    }}
                    placeholder="e.g. 65W USB-C Fast Charger"
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                  <span className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                    SKU / ID (auto-generated, editable)
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, sku: makeSku(draft.name) })}
                      className="flex items-center gap-1 text-[11px] font-semibold text-yellow-700 hover:text-gray-900 uppercase tracking-wide transition-colors"
                    >
                      <RefreshCw size={11} /> Regenerate
                    </button>
                  </span>
                  <input
                    value={draft.sku}
                    onChange={(e) => setDraft({ ...draft, sku: e.target.value })}
                    placeholder="e.g. CHG-65W-01"
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                  />
                </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Category</span>
                    <select
                      value={draft.category_id}
                      onChange={(e) => setDraft({ ...draft, category_id: e.target.value })}
                      className="w-full px-3 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Description (optional)</span>
                  <textarea
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    rows={2}
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all resize-none"
                  />
                </label>

                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-3 flex flex-col gap-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">Pricing (₹)</p>
                  <label className="flex flex-col gap-1.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                      <Lock size={11} /> Purchase price — internal, never shown to buyers
                    </span>
                    <input
                      value={draft.purchase_price}
                      onChange={(e) => setDraft({ ...draft, purchase_price: e.target.value })}
                      inputMode="decimal"
                      placeholder="e.g. 120"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Selling price ₹ (B2C / single)</span>
                      <input
                        value={draft.price}
                        onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                        inputMode="decimal"
                        placeholder="e.g. 249"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">MRP ₹ (optional)</span>
                      <input
                        value={draft.mrp}
                        onChange={(e) => setDraft({ ...draft, mrp: e.target.value })}
                        inputMode="decimal"
                        placeholder="e.g. 399"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                      />
                    </label>
                  </div>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Wholesale price ₹ (B2B / bulk)</span>
                    <input
                      value={draft.wholesale_price}
                      onChange={(e) => setDraft({ ...draft, wholesale_price: e.target.value })}
                      inputMode="decimal"
                      placeholder="e.g. 199"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                    />
                  </label>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-3 flex flex-col gap-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">Inventory</p>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Stock quantity</span>
                      <input
                        value={draft.stock_quantity}
                        onChange={(e) => setDraft({ ...draft, stock_quantity: e.target.value })}
                        inputMode="numeric"
                        placeholder="e.g. 100"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Retail MOQ (min. order, default 1)</span>
                      <input
                        value={draft.retail_moq}
                        onChange={(e) => setDraft({ ...draft, retail_moq: e.target.value })}
                        inputMode="numeric"
                        placeholder="1"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Wholesale MOQ (optional)</span>
                      <input
                        value={draft.wholesale_moq}
                        onChange={(e) => setDraft({ ...draft, wholesale_moq: e.target.value })}
                        inputMode="numeric"
                        placeholder="e.g. 50"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Photo (optional)</span>
                  <div className="flex items-center gap-2">
                    {draft.photo_url ? (
                      <img src={draft.photo_url} alt="" loading="lazy" decoding="async" className="w-12 h-12 rounded-lg object-cover border border-gray-100 shrink-0" />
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

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Product status</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['published', 'draft'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDraft({ ...draft, status: opt })}
                        className={`flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold rounded-xl border transition-all ${
                          draft.status === opt
                            ? 'border-yellow-400 bg-yellow-50 text-gray-900'
                            : 'border-gray-200 bg-gray-50 text-gray-500 hover:border-gray-300'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-full border-2 ${draft.status === opt ? 'border-yellow-500 bg-yellow-400' : 'border-gray-300 bg-white'}`} />
                        {opt === 'published' ? 'Publish Product' : 'Save as Draft'}
                      </button>
                    ))}
                  </div>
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
function supabaseInsertProduct(payload: Record<string, unknown>) {
  return supabase.from('products').insert(payload).select('id, category_id, name, sku, description, price, currency, mrp, wholesale_price, stock_quantity, retail_moq, wholesale_moq, status, photo_url, purchase_price, created_at').maybeSingle();
}
function supabaseUpdateProduct(id: string, payload: Record<string, unknown>) {
  return supabase.from('products').update(payload).eq('id', id);
}
function supabaseDeleteProduct(id: string) {
  return supabase.from('products').delete().eq('id', id);
}
