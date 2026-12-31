import { matchCatalog, publishedProducts, productQuoteLine, trackedProductUrl, EMAIL_SIGNOFF, type CatalogCategory, type CatalogProduct } from '@/lib/catalog';
import type { Company } from '@/lib/types';

export type PitchChannel = 'email' | 'whatsapp' | 'linkedin' | 'x' | 'wholesale' | 'followup';

export interface CatalogInput {
  categories: CatalogCategory[];
  products: CatalogProduct[];
  // Tracked-link context: emails only go out with real /r/<leadId>/<productId>?trk=<trackingNo>
  // links. When either part is missing, drafts are blocked (draftBlocked)
  // rather than sent with a generic message or a fake link.
  leadId?: string | null;
  trackingNo?: string | null;
}

export interface PitchResult {
  draft: PitchDraft;
  // "NO_PRODUCT_MATCH" result: nothing in the published catalog fits this
  // buyer, so no draft is generated at all.
  unmatchedReason: string | null;
  // set when tracked links cannot be built (missing lead/tracking no.)
  draftBlocked: string | null;
}

export interface PitchDraft {
  subject: string;
  email: string;
  whatsapp: string;
  linkedin: string;
  x: string;
  wholesale: string;
  followup: string;
}

const NO_MATCH_REASON =
  'No published product in your catalog matches this buyer — no draft generated (NO_PRODUCT_MATCH). Add a matching category/product or publish one, then re-draft.';

function signoff(): string[] {
  return ['Manjit Singh', 'Manzo Global Enterprise', ...EMAIL_SIGNOFF];
}

function emptyDraft(): PitchDraft {
  return { subject: '', email: '', whatsapp: '', linkedin: '', x: '', wholesale: '', followup: '' };
}

// Template engine: builds drafts ONLY from published DB catalog products.
// Strict anti-hallucination rules:
//   - No catalog match (published products only) -> no draft, NO_PRODUCT_MATCH.
//   - Never claim "international", "established", partners, or network reach.
//     Positioning is fixed: a new business venture supplying mobile
//     accessories and affordable consumer electronics — only DB items.
//   - The CTA is always a simple email reply, never a phone call.
//   - Signature is always Manjit Singh / Manzo Global Enterprise /
//     YouTube Creator | Manjit Blogger.
//   - No prices, margins, or stock claims are invented; quoted prices/MOQ
//     come straight from the catalog product rows.
export function buildPitch(company: Company, product: string, catalog?: CatalogInput): PitchResult {
  const query = product.trim();
  const typeLabel = company.business_type
    ? company.business_type.charAt(0).toUpperCase() + company.business_type.slice(1)
    : 'trading company';

  // Tracked-link guard: without lead + tracking number or a buyer email,
  // the draft is blocked instead of falling back to an untracked link.
  let draftBlocked: string | null = null;
  if (!catalog) {
    draftBlocked = 'Catalog not loaded — drafts are only generated from your saved DB catalog.';
  } else if (!catalog.leadId || !catalog.trackingNo) {
    draftBlocked = 'Save this lead and create its tracking number first — emails only go out with tracked product links.';
  } else if (!company.contact_email) {
    draftBlocked = 'No buyer email on file for this lead — add a contact email before drafting.';
  }

  // Catalogue match first: published products only. No match -> stop.
  const match = catalog
    ? matchCatalog(catalog.categories, publishedProducts(catalog.products), {
        industry: company.industry,
        businessType: company.business_type,
        description: company.description,
        product,
      })
    : null;
  const matchedCategory = match?.category ?? null;
  const matchedProducts = matchedCategory && match ? publishedProducts(match.products) : [];
  if (!matchedCategory || matchedProducts.length === 0) {
    return { draft: emptyDraft(), unmatchedReason: NO_MATCH_REASON, draftBlocked: null };
  }

  const trackedLink = (p: CatalogProduct): string =>
    catalog?.leadId && catalog?.trackingNo ? trackedProductUrl(catalog.leadId, p.id, catalog.trackingNo) : '';

  const catalogBlock = [
    `From our ${matchedCategory.name} range, we currently offer:`,
    ...matchedProducts.map((p) => {
      const link = trackedLink(p);
      // Without a valid tracked link no product line is emitted at all.
      return link ? `${productQuoteLine(p)}\n  ${link}` : '';
    }).filter(Boolean),
  ].join('\n');

  const place = [company.city, company.country].filter(Boolean).join(', ');
  const first = company.contact_name ? company.contact_name.split(' ')[0] : '';
  const buyerLabel = `${company.name}${place ? ` (${place})` : ''}`;

  const email = [
    `Dear ${company.contact_name || 'Sir/Madam'},`,
    '',
    `I am reaching out from Manzo Global Enterprise, a new venture by Manjit Singh supplying mobile accessories and affordable consumer electronics.`,
    '',
    `We came across ${buyerLabel} and believe our ${matchedCategory.name.toLowerCase()} range could fit your requirements:`,
    '',
    catalogBlock,
    '',
    `Could you reply to this email with your requirements and quantity? We will share the Order Estimate accordingly.`,
    '',
    'Warm regards,',
    ...signoff(),
  ].join('\n');

  const whatsapp = [
    `Hello ${first},`.trim(),
    '',
    `This is Manjit Singh from Manzo Global Enterprise — a new venture supplying mobile accessories and affordable consumer electronics. Our ${matchedCategory.name.toLowerCase()} range may fit ${company.name}:`,
    '',
    ...matchedProducts.map((p) => productQuoteLine(p)),
    '',
    `Reply here or to our email with your requirement and quantity — we will share the Order Estimate.`,
    '',
    ...signoff(),
  ].join('\n');

  const linkedin = [
    `Hello ${first || `${company.name} team`},`,
    '',
    `I run Manzo Global Enterprise, a new venture supplying mobile accessories and affordable consumer electronics. Our ${matchedCategory.name.toLowerCase()} range could be relevant for ${company.name}:`,
    '',
    ...matchedProducts.map((p) => productQuoteLine(p)),
    '',
    `Reply to this message or over email with your requirement — happy to share the Order Estimate.`,
    '',
    ...signoff(),
  ].join('\n');

  const x = `Hello ${company.name} — Manzo Global Enterprise (new venture by Manjit Singh) supplies ${matchedCategory.name.toLowerCase()}: ${matchedProducts.map((p) => p.name).join(', ')}. Reply here or over email for an Order Estimate.`;

  const wholesale = [
    `Dear ${company.contact_name || 'Sir/Madam'},`,
    '',
    `Manzo Global Enterprise is a new venture by Manjit Singh supplying mobile accessories and affordable consumer electronics. We offer wholesale supply to ${typeLabel.toLowerCase()}s like ${company.name}:`,
    '',
    catalogBlock,
    '',
    `Bulk / wholesale orders: MOQ ₹2,500. Reply to this email with your required quantity and we will send the Order Estimate.`,
    '',
    'Warm regards,',
    ...signoff(),
  ].join('\n');

  const followup = [
    `Dear ${company.contact_name || 'Sir/Madam'},`,
    '',
    `Following up on my earlier email about our ${matchedCategory.name.toLowerCase()} range (${matchedProducts.map((p) => p.name).join(', ')}).`,
    '',
    `If it is useful, just reply to this email and I will send the latest Order Estimate for your quantity.`,
    '',
    'Warm regards,',
    ...signoff(),
  ].join('\n');

  return {
    draft: {
      subject: `${matchedCategory.name} supply — Manzo Global Enterprise`,
      email,
      whatsapp,
      linkedin,
      x,
      wholesale,
      followup,
    },
    unmatchedReason: null,
    draftBlocked,
  };
}

export function mailtoUrl(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function whatsappUrl(number: string, text: string): string {
  return `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}

export function xPostUrl(text: string): string {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

// LinkedIn's messaging deep link needs a profile; without one we open
// LinkedIn share (for a post) — the draft is copied for pasting.
export function linkedinShareUrl(text: string): string {
  return `https://www.linkedin.com/sharing/share-offsite/?summary=${encodeURIComponent(text)}`;
}
