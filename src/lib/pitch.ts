import { matchCatalog, publishedProducts, trackedProductUrl, EMAIL_SIGNOFF, type CatalogCategory, type CatalogProduct } from '@/lib/catalog';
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
  // null when the catalog has a fitting category for this buyer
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

function signoff(): string[] {
  return ['', ...EMAIL_SIGNOFF];
}

// Template engine: pure string building from company + product facts.
// No prices, margins, or discounts are ever invented — the templates
// only reference "pricing" as a discussion point.
// When a catalog is given, the email/wholesale/followup drafts quote the
// buyer's matching catalog category and products; if nothing fits, the
// drafts say so and the result is flagged via unmatchedReason.
export function buildPitch(company: Company, product: string, catalog?: CatalogInput): PitchResult {
  const query = product.trim();
  const productLine = query || `${company.industry.toLowerCase()} products`;
  const pitchAsBuyer = company.buyer_type !== 'supplier';

  // Missing buyer details or a valid tracked link must block the draft —
  // never fall back to a generic email or a fabricated link.
  let draftBlocked: string | null = null;
  if (catalog) {
    if (!catalog.leadId || !catalog.trackingNo) {
      draftBlocked = 'Save this lead and create its tracking number first — emails only go out with tracked product links.';
    } else if (!company.contact_email) {
      draftBlocked = 'No buyer email on file for this lead — add a contact email before drafting.';
    }
  }

  const typeLabel = company.business_type
    ? company.business_type.charAt(0).toUpperCase() + company.business_type.slice(1)
    : 'trading company';
  const industry = company.industry.toLowerCase() || 'trade';
  const place = [company.city, company.country].filter(Boolean).join(', ');
  const first = company.contact_name ? company.contact_name.split(' ')[0] : '';
  const signature = `— Manjit Singh\nYouTube Creator | Manjit Blogger`;

  const match = catalog
    ? matchCatalog(catalog.categories, catalog.products, {
        industry: company.industry,
        businessType: company.business_type,
        description: company.description,
        product,
      })
    : null;
  const unmatchedReason = catalog && !match?.category
    ? 'No category in your product catalog fits this buyer — add a matching category or product, then re-open this draft.'
    : null;

  const catalogBlock = match?.category
    ? [
        `From our ${match.category.name} range, we currently offer:`,
        ...publishedProducts(match.products).map((p) => {
          const link = catalog?.leadId && catalog?.trackingNo
            ? trackedProductUrl(catalog.leadId, p.id, catalog.trackingNo)
            : '';
          // Without a tracked link no product line is emitted at all.
          return link ? `• ${p.name}${p.description ? ` — ${p.description}` : ''}\n  ${link}` : '';
        }).filter(Boolean),
      ].filter((line) => line.startsWith('From our') || !line.startsWith('•')).join('\n')
    : '';
  const catalogPara = catalogBlock
    ? `${catalogBlock}\n\nFull specifications and quantity-based pricing are available on request.`
    : '';

  const opener = pitchAsBuyer
    ? `We would like to introduce our company as a reliable source for ${productLine}. We believe ${company.name} could be a strong partner for regular supply, given your presence in the ${industry} market.`
    : `We are looking to establish a long-term supply relationship for ${productLine}, and ${company.name}'s ${typeLabel.toLowerCase()} profile in the ${industry} market caught our attention.`;

  const email = [
    `Dear ${company.contact_name || 'Sir/Madam'},`,
    '',
    `I hope this message finds you well.`,
    '',
    `I am reaching out on behalf of Manzo Global Enterprise, an international trading and sourcing company working with partners across India and key global markets.`,
    '',
    `${opener}`,
    '',
    pitchAsBuyer
      ? `We can share our product catalogue, specifications, and best pricing for ${productLine} based on your required quantities and destination.`
      : `Could you please share your product range, specifications, and indicative pricing for ${productLine}? We would be glad to discuss order volumes and delivery schedules.`,
    ...(catalog ? [catalogPara || `Our current catalog does not include ${productLine} — I can still point you to trusted partners who do.`] : []),
    '',
    `Would you be available for a brief call or reply at your convenience to discuss next steps?`,
    '',
    `Warm regards,`,
    ...signoff(),
  ]
    .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
    .join('\n');

  const whatsapp = [
    `Hello ${first},`.trim(),
    '',
    `This is Manzo Global Enterprise. We came across ${company.name} (${typeLabel}${place ? `, ${place}` : ''}) and would like to ${pitchAsBuyer ? `offer our ${productLine} for your supply needs` : `explore sourcing ${productLine} through your company`}.`,
    '',
    `Could we discuss requirements and pricing? Thank you!`,
    '',
    signature,
  ].join('\n');

  const linkedin = [
    `Hello ${first || `${company.name} team`},`,
    '',
    `I'm with Manzo Global Enterprise, an international trading and sourcing company. We came across ${company.name}${place ? ` in ${place}` : ''} and are ${pitchAsBuyer ? `looking to supply ${productLine} to partners in your market` : `sourcing ${productLine} and would love to connect with your team`}.`,
    '',
    `Would you be open to connecting and discussing requirements?`,
    '',
    signature,
  ].join('\n');

  const x = pitchAsBuyer
    ? `Hello ${company.name} — we supply ${productLine} to markets worldwide (Manzo Global Enterprise). Interested in a catalogue and quantity-based pricing? DMs open.`
    : `Hello ${company.name} — we're sourcing ${productLine} for long-term supply (Manzo Global Enterprise). Open to sharing your range? DMs open.`;

  const wholesale = [
    `Dear ${company.contact_name || 'Sir/Madam'},`,
    '',
    `Manzo Global Enterprise is ${pitchAsBuyer ? `offering wholesale supply of ${productLine} to ${typeLabel.toLowerCase()}s like ${company.name}` : `inviting wholesale enquiries for ${productLine} from your range`}.`,
    '',
    pitchAsBuyer
      ? `Wholesale programme: bulk order quantities, repeat-supply schedules, and delivery to ${place || 'your location'}. Final pricing depends on volume and destination — share your required quantity and we will send a quotation.`
      : `We buy in bulk on a repeat basis and would like your wholesale terms for ${productLine}. Kindly share your MOQ, price list for volume orders, and delivery timelines.`,
    ...(catalog ? [catalogPara || `Our current catalog does not cover ${productLine} — happy to suggest alternatives.`] : []),
    '',
    `A short call or reply is all we need to start.`,
    '',
    `Warm regards,`,
    ...signoff(),
  ].join('\n');

  const followup = [
    `Dear ${company.contact_name || 'Sir/Madam'},`,
    '',
    `Following up on my earlier message about ${productLine}.`,
    '',
    pitchAsBuyer
      ? `If it would help, I can send our catalogue and a quantity-based quotation for ${company.city || company.country || 'your market'} — just let me know the volumes you typically handle.`
      : `We remain keen on ${productLine} and would be glad to receive your product range and indicative terms whenever convenient.`,
    '',
    `If the timing is not right, a brief "not now" is helpful too — we will circle back later.`,
    '',
    `Warm regards,`,
    ...signoff(),
  ].join('\n');

  return {
    draft: {
      subject: `Partnership Opportunity — ${productLine.charAt(0).toUpperCase() + productLine.slice(1)}`,
      email,
      whatsapp,
      linkedin,
      x,
      wholesale,
      followup,
    },
    unmatchedReason,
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
