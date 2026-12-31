import { Globe2, LayoutGrid, KanbanSquare, BookmarkCheck, Send, FlaskConical, Radio, Settings, Package, FileText, Crown, ShieldCheck, ClipboardList, Users } from 'lucide-react';

interface Props {
  view: 'discover' | 'pipeline' | 'saved' | 'outreach' | 'catalog' | 'estimates' | 'ceo' | 'cfo' | 'manager' | 'hr';
  onViewChange: (v: 'discover' | 'pipeline' | 'saved' | 'outreach' | 'catalog' | 'estimates' | 'ceo' | 'cfo' | 'manager' | 'hr') => void;
  savedCount: number;
  outreachCount: number;
  mode: 'demo' | 'live';
  onModeChange: (m: 'demo' | 'live') => void;
  onOpenSettings: () => void;
}

export default function Header({ view, onViewChange, savedCount, outreachCount, mode, onModeChange, onOpenSettings }: Props) {
  const demo = mode === 'demo';
  return (
    <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-gray-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          <button onClick={() => onViewChange('discover')} className="flex items-center gap-2.5 group shrink-0">
            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-yellow-400 text-gray-900 group-hover:bg-yellow-300 transition-colors">
              <Globe2 size={20} strokeWidth={2.2} />
            </span>
            <span className="text-left leading-tight hidden md:block">
              <span className="block font-bold text-gray-900 tracking-tight">Manzo Global</span>
              <span className="block text-[11px] font-medium uppercase tracking-widest text-yellow-600">Enterprise</span>
            </span>
          </button>

          <nav className="flex items-center gap-1 bg-gray-100 rounded-full p-1">
            <button
              onClick={() => onViewChange('discover')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'discover' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <LayoutGrid size={15} />
              <span className="hidden lg:inline">Discover</span>
            </button>
            <button
              onClick={() => onViewChange('pipeline')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'pipeline' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <KanbanSquare size={15} />
              <span className="hidden lg:inline">Pipeline</span>
            </button>
            <button
              onClick={() => onViewChange('saved')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'saved' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <BookmarkCheck size={15} />
              <span className="hidden lg:inline">Saved</span>
              {savedCount > 0 && (
                <span className="flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-yellow-400 text-[11px] font-bold text-gray-900">
                  {savedCount}
                </span>
              )}
            </button>
            <button
              onClick={() => onViewChange('catalog')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'catalog' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Package size={15} />
              <span className="hidden lg:inline">Catalog</span>
            </button>
            <button
              onClick={() => onViewChange('estimates')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'estimates' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <FileText size={15} />
              <span className="hidden lg:inline">Estimates</span>
            </button>
            <button
              onClick={() => onViewChange('ceo')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'ceo' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Crown size={15} />
              <span className="hidden lg:inline">CEO AI</span>
            </button>
            <button
              onClick={() => onViewChange('hr')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'hr' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Users size={15} />
              <span className="hidden lg:inline">AI HR</span>
            </button>
            <button
              onClick={() => onViewChange('manager')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'manager' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <ClipboardList size={15} />
              <span className="hidden lg:inline">AI Manager</span>
            </button>
            <button
              onClick={() => onViewChange('cfo')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'cfo' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <ShieldCheck size={15} />
              <span className="hidden lg:inline">CFO AI</span>
            </button>
            <button
              onClick={() => onViewChange('outreach')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                view === 'outreach' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Send size={15} />
              <span className="hidden lg:inline">Outreach</span>
              {outreachCount > 0 && (
                <span className="flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-[11px] font-bold text-white">
                  {outreachCount}
                </span>
              )}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center bg-gray-100 rounded-full p-1" title="Switch data source">
              <button
                onClick={() => onModeChange('demo')}
                className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  demo ? 'bg-gray-900 text-yellow-300 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <FlaskConical size={12} />
                <span className="hidden sm:inline">Demo</span>
              </button>
              <button
                onClick={() => onModeChange('live')}
                className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  !demo ? 'bg-emerald-500 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <Radio size={12} />
                <span className="hidden sm:inline">Live</span>
              </button>
            </div>
            <button
              onClick={onOpenSettings}
              className="flex items-center justify-center w-9 h-9 rounded-full bg-white border border-gray-200 text-gray-500 hover:border-yellow-400 hover:text-gray-900 transition-colors"
              title="Settings — API keys & providers"
              aria-label="Settings"
            >
              <Settings size={16} />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
