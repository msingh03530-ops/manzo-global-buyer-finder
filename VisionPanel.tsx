import { useState } from 'react';
import { ScanEye, Loader2, AlertTriangle, ImagePlus, Sparkles, ArrowRight, CheckCircle2, Zap, Plug, BatteryMedium, ShieldCheck, Ruler } from 'lucide-react';
import { extractFromVision, type VisionExtraction } from '@/lib/vision';

const MAX_IMAGES = 4;

interface Props {
  companyName: string;
  productHint: string;
}

function SpecRow({ label, value, Icon }: { label: string; value: string; Icon: typeof Zap }) {
  return (
    <div className="flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-xl px-3 py-2">
      <Icon size={13} className="text-gray-400 shrink-0" />
      <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 w-20 shrink-0">{label}</span>
      <span className="text-xs font-medium text-gray-900 truncate">{value}</span>
    </div>
  );
}

export default function VisionPanel({ companyName, productHint }: Props) {
  const [imageUrls, setImageUrls] = useState<string[]>(['']);
  const [sourceText, setSourceText] = useState('');
  const [instruction, setInstruction] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VisionExtraction | null>(null);

  const setImage = (idx: number, value: string) => {
    setImageUrls((prev) => prev.map((u, i) => (i === idx ? value : u)));
  };
  const addImage = () => setImageUrls((prev) => (prev.length < MAX_IMAGES ? [...prev, ''] : prev));

  const runExtract = async () => {
    const images = imageUrls.map((u) => u.trim()).filter((u) => /^https?:\/\//.test(u));
    if (images.length === 0 && !sourceText.trim()) {
      setError('Add at least one image link or paste some text (spec sheet, brochure copy) to analyze.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const extraction = await extractFromVision({ images, text: sourceText, instruction });
      setResult(extraction);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extraction failed');
    } finally {
      setRunning(false);
    }
  };

  const s = result?.specs;

  return (
    <div className="border border-gray-200 rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-cyan-100 text-cyan-700">
            <ScanEye size={16} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Vision Extract — Specs & Photos</h3>
            <p className="text-[11px] text-gray-400">Photos · packaging · labels · brochures → structured specs</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-[11px] font-semibold text-gray-600">Image links (up to {MAX_IMAGES}) — product photo, packaging, label, competitor shot</label>
        {imageUrls.map((u, idx) => (
          <div key={idx} className="relative">
            <ImagePlus size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={u}
              onChange={(e) => setImage(idx, e.target.value)}
              placeholder="https://… (image URL)"
              className="w-full pl-9 pr-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:bg-white transition-all placeholder:text-gray-400"
            />
          </div>
        ))}
        {imageUrls.length < MAX_IMAGES && (
          <button onClick={addImage} className="self-start text-[11px] font-semibold text-yellow-700 hover:text-yellow-800 flex items-center gap-1">
            <ImagePlus size={12} /> Add another image
          </button>
        )}
        <label className="text-[11px] font-semibold text-gray-600 mt-1">Text source (optional) — paste spec-sheet or brochure text</label>
        <textarea
          value={sourceText}
          onChange={(e) => setSourceText(e.target.value)}
          rows={3}
          placeholder="e.g. paste the label or spec-sheet text here…"
          className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:bg-white transition-all placeholder:text-gray-400 resize-y"
        />
        <label className="text-[11px] font-semibold text-gray-600">Instruction (optional) — e.g. "compare these two adapters"</label>
        <input
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder={`What should I extract for ${companyName || 'this product'}?`}
          className="w-full px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:bg-white transition-all placeholder:text-gray-400"
        />
        <button
          onClick={() => void runExtract()}
          disabled={running}
          className="mt-1 flex items-center justify-center gap-2 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-4 py-2.5 rounded-xl transition-colors disabled:opacity-50"
        >
          {running ? <Loader2 size={13} className="animate-spin" /> : <ScanEye size={13} />}
          {running ? 'Analyzing…' : 'Extract Specs'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl px-3 py-2.5">
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {result && (
        <div className="flex flex-col gap-2.5 border-t border-gray-100 pt-3">
          {result.status === 'fallback' ? (
            <div className="flex items-start gap-2 bg-gray-50 border border-gray-200 text-gray-600 text-xs rounded-xl px-3 py-2.5">
              <AlertTriangle size={13} className="shrink-0 mt-0.5" />
              Extraction is not available right now{result.reason ? `: ${result.reason}` : '.'} The pipeline continues safely — try again later.
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="flex items-center gap-1 text-xs font-bold text-gray-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                  <CheckCircle2 size={12} /> {result.product_type ?? 'Product'}
                </span>
                {result.confidence !== null && (
                  <span className="text-[11px] text-gray-400">confidence {(result.confidence * 100).toFixed(0)}%</span>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                {s?.wattage_w !== null && s?.wattage_w !== undefined && (
                  <SpecRow label="Wattage" value={`${s.wattage_w} W`} Icon={Zap} />
                )}
                {s?.voltage && <SpecRow label="Voltage" value={s.voltage} Icon={Zap} />}
                {s?.current && <SpecRow label="Current" value={s.current} Icon={Zap} />}
                {s?.capacity && <SpecRow label="Capacity" value={s.capacity} Icon={BatteryMedium} />}
                {s?.connectors?.length ? <SpecRow label="Ports" value={s.connectors.join(', ')} Icon={Plug} /> : null}
                {s?.certifications?.length ? <SpecRow label="Certs" value={s.certifications.join(', ')} Icon={ShieldCheck} /> : null}
                {result.summary && <SpecRow label="Summary" value={result.summary} Icon={Ruler} />}
              </div>

              {result.next_step && (
                <div className="flex items-start gap-2 bg-yellow-50/70 border border-yellow-100 rounded-xl px-3 py-2.5">
                  <Sparkles size={13} className="text-yellow-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-yellow-900/80 leading-relaxed">
                    <span className="font-semibold">Suggested next step:</span> {result.next_step}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {!result && !running && !error && (
        <p className="text-xs text-gray-400">
          Paste image links or brochure text for {productHint || 'this product'} and extract wattage, voltage, ports, capacity, certifications and model details as clean structured data.
        </p>
      )}
    </div>
  );
}
