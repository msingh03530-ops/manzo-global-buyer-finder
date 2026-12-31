import { useEffect, useState } from 'react';
import { X, Mail, MessageCircle, Copy, Check, Wand2, Radar, MousePointerClick, Eye, Linkedin, Twitter, Package, RefreshCw, Send, Loader2, AlertTriangle } from 'lucide-react';
import { buildPitch, mailtoUrl, whatsappUrl, xPostUrl, linkedinShareUrl, type PitchChannel } from '@/lib/pitch';
import { enqueueOutreach, isUnsubscribed } from '@/lib/outreach';
import { ensureTrackingNo } from '@/lib/catalog';
import { createTracking, fetchTrackingForLead, type TrackingInfo } from '@/lib/signals';
import type { Company } from '@/lib/types';

interface Tracked {
  openUrl: string;
  clickUrl: (dest: string) => string;
}

interface Props {
  company: Company;
  product: string;
  leadId?: string | null;
  catalog?: { categories: import('@/lib/catalog').CatalogCategory[]; products: import('@/lib/catalog').CatalogProduct[]; leadId?: string | null };
  onClose: () => void;
}

export default function PitchModal({ company, product, leadId, catalog, onClose }: Props) {
  const [trackingNo, setTrackingNo] = useState<string | null>(null);
  const { draft, unmatchedReason, draftBlocked } = catalog
    ? buildPitch(company, product, { ...catalog, trackingNo })
    : buildPitch(company, product);
  const CHANNEL_TABS: Array<{ key: PitchChannel; label: string; icon: typeof Mail }> = [
    { key: 'email', label: 'Email', icon: Mail },
    { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
    { key: 'linkedin', label: 'LinkedIn', icon: Linkedin },
    { key: 'x', label: 'X', icon: Twitter },
    { key: 'wholesale', label: 'Wholesale', icon: Package },
    { key: 'followup', label: 'Follow-up', icon: RefreshCw },
  ];
  const [tab, setTab] = useState<PitchChannel>('email');
  const [subject, setSubject] = useState(draft.subject);
  const [texts, setTexts] = useState({
    email: draft.email,
    whatsapp: draft.whatsapp,
    linkedin: draft.linkedin,
    x: draft.x,
    wholesale: draft.wholesale,
    followup: draft.followup,
  });
  const [unmatched, setUnmatched] = useState<string | null>(unmatchedReason);
  const [blocked, setBlocked] = useState<string | null>(draftBlocked);
  const [copied, setCopied] = useState(false);
  const [queued, setQueued] = useState<string | null>(null);
  const [queueing, setQueueing] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [tracked, setTracked] = useState<Tracked | null>(null);
  const [tracking, setTracking] = useState<TrackingInfo | null>(null);
  const [trackNote, setTrackNote] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeText = texts[tab];
  const setActiveText = (value: string) => setTexts((prev) => ({ ...prev, [tab]: value }));

  // Create a tracking row when the modal opens for a saved lead, then wrap
  // the outgoing email with the open pixel and a click-tracked website link.
  useEffect(() => {
    if (!catalog) return;
    let cancelled = false;
    if (leadId && company.contact_email) {
      ensureTrackingNo({
        leadId,
        companyName: company.name,
        recipient: company.contact_email,
        subject: draft.subject,
      }).then((no) => {
        if (!cancelled) setTrackingNo(no);
      }).catch(() => undefined);
    } else {
      setTrackingNo(null);
    }
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId, company.contact_email, !!catalog]);

  // Load existing tracking stats for this lead (from earlier sends)
  useEffect(() => {
    if (!leadId) return;
    fetchTrackingForLead(leadId)
      .then((rows) => {
        if (rows.length > 0) setTracking(rows[0]);
      })
      .catch(() => undefined);
  }, [leadId]);

  const sendForApproval = async () => {
    setQueueError(null);
    if (!leadId) {
      setQueueError('Save this lead first — the approval queue works on saved leads.');
      return;
    }
    const isEmailDraft = tab === 'email' || tab === 'wholesale' || tab === 'followup';
    const recipient = isEmailDraft ? company.contact_email : company.whatsapp;
    if (!recipient) {
      setQueueError(isEmailDraft ? 'No email on file for this lead.' : 'No WhatsApp number on file for this lead.');
      return;
    }
    if (isEmailDraft && await isUnsubscribed(recipient)) {
      setQueueError(`${recipient} unsubscribed — queuing is blocked.`);
      return;
    }
    setQueueing(true);
    try {
      await enqueueOutreach({
        leadId,
        companyName: company.name,
        channel: isEmailDraft ? 'email' : 'whatsapp',
        recipient,
        subject,
        body: activeText,
      });
      setQueued(tab);
    } catch (err) {
      setQueueError(err instanceof Error ? err.message : 'Could not add to the queue');
    } finally {
      setQueueing(false);
    }
  };

  const copyActive = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = activeText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-yellow-100 text-yellow-700 shrink-0">
              <Wand2 size={16} />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-gray-900 truncate">Cold Outreach — {company.name}</h2>
              <p className="text-[11px] text-gray-400">Drafted from Manzo Global Enterprise. Edit before sending.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100 text-gray-500 transition-colors shrink-0" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 pt-4 flex items-center gap-1 bg-gray-100 rounded-full p-1 mx-5 self-start flex-wrap">
          {CHANNEL_TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                tab === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        <div className="px-5 py-4 overflow-y-auto flex-1 flex flex-col gap-3">
          {(tab === 'email' || tab === 'wholesale' || tab === 'followup') && (
            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Subject</span>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
              />
            </label>
          )}
          <label className="flex flex-col gap-1.5 flex-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              Message ({CHANNEL_TABS.find((t) => t.key === tab)?.label})
            </span>
            <textarea
              value={activeText}
              onChange={(e) => setActiveText(e.target.value)}
              rows={tab === 'x' ? 4 : tab === 'linkedin' || tab === 'whatsapp' ? 8 : 12}
              className="w-full px-3.5 py-3 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all resize-none leading-relaxed flex-1"
            />
          </label>

          {blocked && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 text-[11px] rounded-xl px-3 py-2.5">
              <AlertTriangle size={13} className="shrink-0 mt-0.5" />
              <span><strong>Draft blocked:</strong> {blocked}</span>
            </div>
          )}

          {unmatched && !blocked && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-300 text-amber-800 text-[11px] rounded-xl px-3 py-2.5">
              <AlertTriangle size={13} className="shrink-0 mt-0.5" />
              <span><strong>Unmatched lead:</strong> {unmatched}</span>
            </div>
          )}

          {(tab === 'email' || tab === 'wholesale' || tab === 'followup') && catalog && !blocked && (
            <button
              onClick={() => {
                const { draft: redraft, unmatchedReason: reason, draftBlocked: blockedReason } = buildPitch(company, product, { ...catalog, trackingNo });
                setSubject(redraft.subject);
                setTexts({
                  email: redraft.email,
                  whatsapp: redraft.whatsapp,
                  linkedin: redraft.linkedin,
                  x: redraft.x,
                  wholesale: redraft.wholesale,
                  followup: redraft.followup,
                });
                setUnmatched(reason);
                setBlocked(blockedReason);
              }}
              className="flex items-center gap-1.5 text-[11px] font-semibold text-yellow-700 hover:text-gray-900 transition-colors self-start"
            >
              <RefreshCw size={12} /> Re-draft from the latest catalog
            </button>
          )}

          {tab === 'email' && trackNote && (
            <div className="flex items-start gap-2 bg-violet-50 border border-violet-200 text-violet-800 text-[11px] rounded-xl px-3 py-2.5">
              <Radar size={13} className="shrink-0 mt-0.5" />
              <span>{trackNote}{!tracked && ' (tracking unavailable — send without it)'}</span>
            </div>
          )}

          {tracking && (tracking.open_count > 0 || tracking.click_count > 0) && (
            <div className="flex items-center gap-4 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5 text-[11px] font-semibold text-emerald-800">
              <span className="flex items-center gap-1.5"><Eye size={13} /> Opened {tracking.open_count}×</span>
              <span className="flex items-center gap-1.5"><MousePointerClick size={13} /> Clicked {tracking.click_count}×</span>
              {tracking.last_event_at && (
                <span className="ml-auto font-normal text-emerald-600">
                  last event {new Date(tracking.last_event_at).toLocaleDateString()}
                </span>
              )}
            </div>
          )}

          <div className="text-[11px] text-gray-400 flex items-center gap-1.5">
            <Copy size={11} />
            Recipient: {tab === 'whatsapp'
              ? company.whatsapp ? `+${company.whatsapp}` : 'no WhatsApp number on file'
              : company.contact_email || 'no email on file'}
          </div>

          {queueError && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] rounded-xl px-3 py-2.5">
              <Radar size={13} className="shrink-0 mt-0.5" /> {queueError}
            </div>
          )}

          {queued && (
            <div className="flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] rounded-xl px-3 py-2.5">
              <Check size={13} className="shrink-0 mt-0.5" />
              Added to the approval queue — nothing sends until you approve it in the Outreach tab.
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-gray-100 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => void sendForApproval()}
              disabled={queueing || !!blocked || !!unmatched}
              className="flex items-center justify-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl border border-gray-300 text-gray-700 bg-white hover:border-yellow-400 hover:text-gray-900 transition-colors disabled:opacity-50 shrink-0"
            >
              {queueing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              Send for Approval
            </button>
            <div className="flex flex-col sm:flex-row gap-2 sm:ml-auto flex-1 justify-end">
              <button
                onClick={() => void copyActive()}
                className={`flex items-center justify-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl border transition-colors ${
                  copied ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-gray-200 text-gray-600 hover:border-yellow-400 hover:text-gray-900'
                }`}
              >
                {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
            {tab === 'email' && (
              <a
                href={mailtoUrl(company.contact_email, subject, texts.email)}
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-center gap-1.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-5 py-2.5 rounded-xl transition-colors"
              >
                <Mail size={15} /> Send via Email
              </a>
            )}
            {tab === 'whatsapp' && (company.whatsapp ? (
              <a
                href={whatsappUrl(company.whatsapp, texts.whatsapp)}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-center gap-1.5 text-sm font-semibold text-white bg-emerald-500 hover:bg-emerald-600 px-5 py-2.5 rounded-xl transition-colors"
              >
                <MessageCircle size={15} /> Send via WhatsApp
              </a>
            ) : (
              <span className="flex items-center justify-center gap-1.5 text-sm font-medium text-gray-400 bg-gray-100 px-5 py-2.5 rounded-xl cursor-not-allowed">
                <MessageCircle size={15} /> No WhatsApp number
              </span>
            ))}
            {tab === 'linkedin' && (
              <a
                href={company.linkedin ? company.linkedin : linkedinShareUrl(texts.linkedin)}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                  if (company.linkedin) void navigator.clipboard.writeText(texts.linkedin).catch(() => {});
                }}
                className="flex items-center justify-center gap-1.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 px-5 py-2.5 rounded-xl transition-colors"
              >
                <Linkedin size={15} /> {company.linkedin ? 'Open Profile — message is copied' : 'Open LinkedIn'}
              </a>
            )}
            {tab === 'x' && (
              <a
                href={xPostUrl(texts.x)}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-center gap-1.5 text-sm font-semibold text-white bg-gray-900 hover:bg-gray-800 px-5 py-2.5 rounded-xl transition-colors"
              >
                <Twitter size={15} /> Post on X
              </a>
            )}
            {(tab === 'wholesale' || tab === 'followup') && (
              <a
                href={mailtoUrl(company.contact_email, subject, texts[tab])}
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-center gap-1.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-5 py-2.5 rounded-xl transition-colors"
              >
                <Mail size={15} /> Send via Email
              </a>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}