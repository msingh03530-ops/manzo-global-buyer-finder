import * as React from 'react';
import {
  Activity, Bell, BookmarkCheck, Bot, BriefcaseBusiness, Building2,
  Crown, FileText, Globe2, LayoutDashboard, Menu, Package, Radio, Send, Settings,
  ShieldCheck, Users, X,
} from 'lucide-react';
import AgentStatusPanel from '@/components/AgentStatusPanel';

interface Props {
  view: 'discover' | 'pipeline' | 'saved' | 'outreach' | 'catalog' | 'estimates' | 'ceo' | 'cfo' | 'manager' | 'hr';
  onViewChange: (v: 'discover' | 'pipeline' | 'saved' | 'outreach' | 'catalog' | 'estimates' | 'ceo' | 'cfo' | 'manager' | 'hr') => void;
  savedCount: number;
  outreachCount: number;
  mode: 'demo' | 'live';
  onModeChange: (m: 'demo' | 'live') => void;
  onOpenSettings: () => void;
}

type View = Props['view'];

type NavItem = { view: View; label: string; icon: typeof Globe2; badge?: number };

const primaryItems: NavItem[] = [
  { view: 'discover', label: 'Dashboard', icon: LayoutDashboard },
  { view: 'discover', label: 'Global Buyer Search', icon: Globe2 },
  { view: 'pipeline', label: 'Lead Finder', icon: Activity },
  { view: 'saved', label: 'Company Profiles', icon: Building2 },
  { view: 'saved', label: 'Saved Buyers', icon: BookmarkCheck },
  { view: 'pipeline', label: 'Pipeline', icon: BriefcaseBusiness },
];

export default function Header({ view, onViewChange, savedCount, outreachCount, mode, onModeChange, onOpenSettings }: Props) {
  const demo = mode === 'demo';
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const navigate = (next: View) => {
    onViewChange(next);
    setMobileOpen(false);
  };

  const renderItem = (item: NavItem, index: number) => {
    const active = item.view === view && (index === 0 || index === 1 ? view === 'discover' : true);
    return (
      <button
        key={`${item.label}-${index}`}
        onClick={() => navigate(item.view)}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-left transition-colors ${
          active ? 'bg-yellow-400 text-gray-950 shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
        }`}
      >
        <item.icon size={16} strokeWidth={2.1} />
        <span className="flex-1">{item.label}</span>
        {item.badge ? <span className="min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center">{item.badge}</span> : null}
      </button>
    );
  };

  return (
    <>
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-50 w-60 flex-col glass px-3 py-5 rounded-none border-0 border-r border-white/60">
        <button onClick={() => navigate('discover')} className="flex items-center gap-3 px-3 pb-6 text-left">
          <span className="flex items-center justify-center w-11 h-11 rounded-2xl bg-slate-950 text-yellow-300 shadow-sm">
            <Globe2 size={26} />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-black tracking-tight text-slate-950">MANZO GLOBAL</span>
            <span className="block text-[11px] font-bold tracking-[0.18em] text-yellow-600">ENTERPRISE</span>
            <span className="block text-[9px] text-slate-400 mt-1">Discover. Connect. Trade.</span>
          </span>
        </button>

        <nav className="flex flex-col gap-1 overflow-y-auto pr-1">
          {primaryItems.map(renderItem)}
          <div className="px-3 pt-5 pb-2 text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">AI Agents</div>
          {[
            { view: 'manager' as const, label: 'AI Manager', icon: Bot },
            { view: 'cfo' as const, label: 'AI CFO / Risk Gatekeeper', icon: ShieldCheck },
            { view: 'hr' as const, label: 'AI HR', icon: Users },
            { view: 'ceo' as const, label: 'CEO AI Agent', icon: Crown },
          ].map((item) => renderItem(item, item.label.length))}
          <div className="px-3 pt-5 pb-2 text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">Workspace</div>
          {[
            { view: 'outreach' as const, label: 'Outreach', icon: Send, badge: outreachCount },
            { view: 'estimates' as const, label: 'Order Estimates', icon: FileText },
            { view: 'catalog' as const, label: 'Catalog', icon: Package },
          ].map((item) => renderItem(item, item.label.length + 10))}
        </nav>

        <div className="mt-auto pt-4">
          <AgentStatusPanel />
        </div>

        <div className="pt-3 border-t border-slate-100">
          <button onClick={onOpenSettings} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950 transition-colors">
            <Settings size={16} /> Settings
          </button>
        </div>
      </aside>

      <header className="glass-strong fixed top-0 right-0 left-0 lg:left-60 z-40 h-16 rounded-none border-0 border-b border-white/60">
        <div className="h-full px-4 sm:px-6 flex items-center gap-3">
          <button onClick={() => setMobileOpen((v) => !v)} className="lg:hidden flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 text-slate-600" aria-label="Open menu">
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="hidden sm:flex items-center gap-2 flex-1 max-w-xl h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
            <Globe2 size={16} />
            <span className="text-sm">Search anything… (e.g. chargers, cables, buyers)</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <div className="flex items-center rounded-full border border-slate-200 bg-slate-50 p-1">
              <button onClick={() => onModeChange('demo')} className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${demo ? 'bg-yellow-400 text-slate-950' : 'text-slate-500 hover:text-slate-900'}`}>Demo</button>
              <button onClick={() => onModeChange('live')} className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${!demo ? 'bg-emerald-500 text-white' : 'text-slate-500 hover:text-slate-900'}`}>Live</button>
            </div>
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-full px-3 py-2"><span className="w-2 h-2 rounded-full bg-emerald-500" />System Online</span>
            <button className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full border border-slate-200 text-slate-500 hover:text-slate-950 hover:border-yellow-400 transition-colors" aria-label="Notifications"><Bell size={16} /></button>
            <button onClick={onOpenSettings} className="flex items-center justify-center w-9 h-9 rounded-full border border-slate-200 text-slate-500 hover:text-slate-950 hover:border-yellow-400 transition-colors" aria-label="Settings"><Settings size={16} /></button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 glass-strong pt-20 px-4 overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-black tracking-wide text-slate-950">MANZO GLOBAL ENTERPRISE</span>
            <button onClick={() => setMobileOpen(false)} className="p-2 rounded-lg bg-slate-100"><X size={18} /></button>
          </div>
          <nav className="flex flex-col gap-1 pb-8">
            {primaryItems.map(renderItem)}
            <div className="px-3 pt-5 pb-2 text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">AI Agents</div>
            {[
              { view: 'manager' as const, label: 'AI Manager', icon: Bot },
              { view: 'cfo' as const, label: 'AI CFO / Risk Gatekeeper', icon: ShieldCheck },
              { view: 'hr' as const, label: 'AI HR', icon: Users },
              { view: 'ceo' as const, label: 'CEO AI Agent', icon: Crown },
            ].map((item) => renderItem(item, item.label.length))}
            <div className="px-3 pt-5 pb-2 text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">Workspace</div>
            {[
              { view: 'outreach' as const, label: 'Outreach', icon: Send, badge: outreachCount },
              { view: 'estimates' as const, label: 'Order Estimates', icon: FileText },
              { view: 'catalog' as const, label: 'Catalog', icon: Package },
            ].map((item) => renderItem(item, item.label.length + 10))}
          </nav>
        </div>
      )}
    </>
  );
}
