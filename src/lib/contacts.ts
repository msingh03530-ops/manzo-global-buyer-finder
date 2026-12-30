// Contact Agent client: waterfall contact enrichment for saved leads.
// Reuses the live-search edge function (mode: 'enrich') and persists
// results per lead in the contact_enrichment table.

import { supabase } from '@/lib/supabase';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export type ContactStatus = 'verified' | 'unverified' | 'unavailable';

export interface ContactChannel {
  value: string;
  status: ContactStatus;
  source: string;
}

export interface ContactEnrichment {
  website: ContactChannel;
  email: ContactChannel;
  phone: ContactChannel;
  whatsapp: ContactChannel;
  linkedin: ContactChannel;
  instagram: ContactChannel;
  email_domain: string;
  mx_ok: boolean | null;
}

export interface EnrichmentRow {
  id: string;
  lead_id: string;
  company_name: string;
  website: string;
  email: string;
  phone: string;
  whatsapp: string;
  linkedin: string;
  instagram: string;
  website_status: ContactStatus;
  email_status: ContactStatus;
  phone_status: ContactStatus;
  whatsapp_status: ContactStatus;
  linkedin_status: ContactStatus;
  instagram_status: ContactStatus;
  mx_ok: boolean | null;
  email_domain: string;
  sources: string[];
  created_at: string;
}

export async function enrichCompanyContacts(input: {
  name: string;
  website: string;
  city: string;
  country: string;
  knownEmail: string;
  knownPhone: string;
  providerKey: string | null;
}): Promise<ContactEnrichment> {
  const res = await fetch(`${FN_URL}/live-search`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({
      mode: 'enrich',
      name: input.name,
      website: input.website,
      city: input.city,
      country: input.country,
      knownEmail: input.knownEmail,
      knownPhone: input.knownPhone,
      apiKey: input.providerKey,
    }),
  });
  const body = await res.json().catch(() => ({}) as { enrichment?: ContactEnrichment; error?: string });
  if (!res.ok || body.error) throw new Error(body.error || `Enrichment failed (${res.status})`);
  if (!body.enrichment?.email) throw new Error('Unexpected enrichment response');
  return body.enrichment;
}

function rowToEnrichment(row: EnrichmentRow): ContactEnrichment & { id: string; createdAt: string } {
  const ch = (value: string, status: ContactStatus): ContactChannel => ({
    value,
    status,
    source: '',
  });
  return {
    id: row.id,
    createdAt: row.created_at,
    website: ch(row.website, row.website_status),
    email: ch(row.email, row.email_status),
    phone: ch(row.phone, row.phone_status),
    whatsapp: ch(row.whatsapp, row.whatsapp_status),
    linkedin: ch(row.linkedin, row.linkedin_status),
    instagram: ch(row.instagram, row.instagram_status),
    email_domain: row.email_domain,
    mx_ok: row.mx_ok,
  };
}

export async function fetchEnrichmentForLead(leadId: string): Promise<Array<ContactEnrichment & { id: string; createdAt: string }>> {
  const { data, error } = await supabase
    .from('contact_enrichment')
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw new Error('Could not load saved enrichment');
  return (data ?? []).map((r) => rowToEnrichment(r as EnrichmentRow));
}

export async function saveEnrichment(leadId: string, companyName: string, e: ContactEnrichment): Promise<void> {
  const ch = (c: ContactChannel) => ({
    value: c.value,
    status: c.status,
    source: c.source,
  });
  const website = ch(e.website);
  const email = ch(e.email);
  const phone = ch(e.phone);
  const whatsapp = ch(e.whatsapp);
  const linkedin = ch(e.linkedin);
  const instagram = ch(e.instagram);
  const { error } = await supabase.from('contact_enrichment').insert({
    lead_id: leadId,
    company_name: companyName,
    website: website.value,
    email: email.value,
    phone: phone.value,
    whatsapp: whatsapp.value,
    linkedin: linkedin.value,
    instagram: instagram.value,
    website_status: website.status,
    email_status: email.status,
    phone_status: phone.status,
    whatsapp_status: whatsapp.status,
    linkedin_status: linkedin.status,
    instagram_status: instagram.status,
    mx_ok: e.mx_ok,
    email_domain: e.email_domain,
    sources: [website, email, phone, whatsapp, linkedin, instagram]
      .map((c) => c.source)
      .filter(Boolean),
  });
  if (error) throw new Error('Could not store enrichment result');
}
