import { Database, SearchCheck, ClipboardList, TrendingUp } from 'lucide-react';

interface Props {
  totalCompanies: number;
  resultCount: number;
  savedCount: number;
  searchCount: number;
  loading: boolean;
}

export default function StatsBar({ totalCompanies, resultCount, savedCount, searchCount, loading }: Props) {
  const stats = [
    { icon: Database, label: 'Directory size', value: loading ? '—' : totalCompanies, accent: 'text-blue-600 bg-blue-50' },
    { icon: SearchCheck, label: 'Current results', value: loading ? '—' : resultCount, accent: 'text-yellow-600 bg-yellow-50' },
    { icon: ClipboardList, label: 'Saved leads', value: loading ? '—' : savedCount, accent: 'text-emerald-600 bg-emerald-50' },
    { icon: TrendingUp, label: 'Searches run', value: loading ? '—' : searchCount, accent: 'text-rose-600 bg-rose-50' },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {stats.map((s) => (
        <div key={s.label} className="bg-white border border-gray-200 rounded-2xl p-4 flex items-center gap-3 shadow-sm">
          <span className={`flex items-center justify-center w-10 h-10 rounded-xl shrink-0 ${s.accent}`}>
            <s.icon size={18} />
          </span>
          <div className="min-w-0">
            <div className="text-xl font-bold text-gray-900 leading-none">{s.value}</div>
            <div className="text-xs text-gray-500 mt-1 truncate">{s.label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
