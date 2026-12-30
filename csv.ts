import type { SavedLead } from '@/lib/types';

function csvCell(value: string | number | boolean): string {
  const s = String(value ?? '');
  // wrap in quotes when the value contains separators, quotes or newlines
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function leadsToCsv(leads: SavedLead[]): string {
  const header = [
    'Business Name',
    'Business Type',
    'Industry',
    'Contact Person',
    'Contact Role',
    'Email',
    'Phone',
    'WhatsApp',
    'Website',
    'Instagram',
    'LinkedIn',
    'Address',
    'City',
    'Country',
    'Status',
    'Match Score',
    'Notes',
    'Saved On',
  ];
  const rows = leads.map((l) => {
    const c = l.company;
    return [
      c?.name ?? '',
      c?.business_type ?? '',
      c?.industry ?? '',
      c?.contact_name ?? '',
      c?.contact_role ?? '',
      c?.contact_email ?? '',
      c?.phone ?? '',
      c?.whatsapp ? `+${c.whatsapp}` : '',
      c?.website ?? '',
      c?.instagram ?? '',
      c?.linkedin ?? '',
      c?.address ?? '',
      c?.city ?? '',
      c?.country ?? '',
      l.status,
      c?.match_score ?? '',
      l.notes ?? '',
      l.created_at ? new Date(l.created_at).toISOString().slice(0, 10) : '',
    ].map(csvCell).join(',');
  });
  return [header.map(csvCell).join(','), ...rows].join('\r\n');
}

export function downloadLeadsCsv(leads: SavedLead[], filename = 'manzo-global-leads.csv') {
  // UTF-8 BOM so Excel / Google Sheets keep special characters (names, addresses) intact
  const csv = '\uFEFF' + leadsToCsv(leads);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
