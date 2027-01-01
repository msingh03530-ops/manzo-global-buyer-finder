import { supabase } from '@/lib/supabase';

export interface CatalogCategory {
  id: string;
  name: string;
  keywords: string;
  created_at: string;
}

export interface CatalogProduct {
  id: string;
  category_id: string;
  name: string;
  sku: string;
  description: string;
  price: number | null;
  currency: string;
  mrp: number | null;
  wholesale_price: number | null;
  stock_quantity: number;
  retail_moq: number;
  wholesale_moq: number | null;
  status: 'published' | 'draft';
  photo_url: string;
  purchase_price: number | null;
  created_at: string;
}

export interface CatalogMatch {
  category: CatalogCategory | null;
  products: CatalogProduct[];
}

export const EMAIL_SIGNOFF = ['Manjit Singh', 'YouTube Creator | Manjit Blogger'] as const;

export async function fetchCategories(): Promise<CatalogCategory[]> {
  const { data, error } = await supabase
    .from('product_categories')
    .select('*')
    .order('name');
  if (error) throw new Error('Could not load catalog categories. Please try again.');
  return (data ?? []) as CatalogCategory[];
}

export async function fetchProducts(): Promise<CatalogProduct[]> {
  const { data, error } = await supabase
    .from('products')
    .select('id, category_id, name, sku, description, price, currency, mrp, wholesale_price, stock_quantity, retail_moq, wholesale_moq, status, photo_url, purchase_price, created_at')
    .order('name');
  if (error) throw new Error('Could not load catalog products. Please try again.');
  return (data ?? []) as CatalogProduct[];
}

const PRODUCT_PAGE_BASE = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/product-page`;

// Clean standalone product page (no purchase price anywhere on it)
export function productPageUrl(productId: string): string {
  return `${PRODUCT_PAGE_BASE}/p/${productId}`;
}

// Click-tracked redirect used in outreach emails; carries the tracking
// number, logs the click, then lands on the clean product page.
export function trackedProductUrl(leadId: string, productId: string, trackingNo: string): string {
  return `${PRODUCT_PAGE_BASE}/r/${encodeURIComponent(leadId)}/${productId}?trk=${encodeURIComponent(trackingNo)}`;
}

// Creates (or reuses) an email-tracking row directly and returns its id as
// the tracking number used in /r/ links. Returns null when it cannot be
// created — callers must block the draft rather than send an untracked link.
export async function ensureTrackingNo(opts: {
  leadId: string;
  companyName: string;
  recipient: string;
  subject: string;
}): Promise<string | null> {
  const { data: existing } = await supabase
    .from('email_tracking')
    .select('id')
    .eq('lead_id', opts.leadId)
    .eq('recipient', opts.recipient)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing?.id) return existing.id as string;
  const { data, error } = await supabase
    .from('email_tracking')
    .insert({
      lead_id: opts.leadId,
      company_name: opts.companyName,
      recipient: opts.recipient,
      subject: opts.subject,
    })
    .select('id')
    .maybeSingle();
  if (error || !data) return null;
  return data.id as string;
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);
}

// Score how well a category fits a company: category name + keywords are
// compared against the company's industry, business type, description and
// product search terms. Returns a score; 0 means no fit at all.
function scoreCategory(
  category: CatalogCategory,
  fields: { industry: string; businessType: string; description: string; product: string },
): number {
  const haystack = tokens(
    [fields.industry, fields.businessType, fields.description, fields.product].join(' '),
  );
  const terms = tokens(`${category.name} ${category.keywords}`);
  if (terms.length === 0) return 0;
  let score = 0;
  for (const term of terms) {
    if (haystack.includes(term)) score += term.length;
    else if (haystack.some((h) => h.includes(term) || term.includes(h))) score += 1;
  }
  return score;
}

// Pick the best-fitting category (and its products) for a company, or null
// when nothing in the catalog plausibly matches.
export function matchCatalog(
  categories: CatalogCategory[],
  products: CatalogProduct[],
  fields: { industry: string; businessType: string; description: string; product: string },
): CatalogMatch {
  let best: CatalogCategory | null = null;
  let bestScore = 0;
  for (const category of categories) {
    const s = scoreCategory(category, fields);
    if (s > bestScore) {
      best = category;
      bestScore = s;
    }
  }
  if (!best) return { category: null, products: [] };
  return {
    category: best,
    products: products.filter((p) => p.category_id === best!.id),
  };
}

// Only published products may appear in outreach email drafts.
export function publishedProducts(products: CatalogProduct[]): CatalogProduct[] {
  return products.filter((p) => p.status === 'published');
}

// Quote lines for outreach drafts: SKU when present, description when
// present, with ₹-based price anchors and minimum order quantities —
// retail MOQ for single-piece buyers, wholesale MOQ for bulk.
export function productQuoteLine(p: CatalogProduct): string {
  const sku = p.sku ? ` [${p.sku}]` : '';
  const wholesale = p.wholesale_price != null ? ` — wholesale ₹${p.wholesale_price}` : '';
  const single = p.price != null ? ` — ₹${p.price} single piece` : '';
  const retailMoq = p.retail_moq > 1 ? ` (minimum order ${p.retail_moq})` : '';
  const wholesaleMoq = p.wholesale_moq != null ? ` (bulk minimum order ${p.wholesale_moq})` : '';
  return `• ${p.name}${sku}${p.description ? ` — ${p.description}` : ''}${wholesale}${wholesaleMoq}${single}${retailMoq}`;
}
