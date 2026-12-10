import { useState } from 'react';
import type { ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';

export interface DashboardNavItem {
  id: string;
  label: string;
  icon: ReactNode;
}

export default function PartnerDashboardNav({ items, activeId, onChange, primaryIds }: {
  items: DashboardNavItem[];
  activeId: string;
  onChange: (id: string) => void;
  primaryIds: string[];
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const primary = items.filter((item) => primaryIds.includes(item.id));
  const secondary = items.filter((item) => !primaryIds.includes(item.id));
  const select = (id: string) => { onChange(id); setMoreOpen(false); };

  return <>
    <aside className='fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white px-4 py-6 dark:border-gray-800 dark:bg-gray-900 md:flex'>
      <div className='px-3 pb-6'><p className='text-xs font-semibold uppercase tracking-wide text-blue-600'>TripSangi</p><p className='mt-1 text-lg font-bold text-slate-900 dark:text-white'>Partner space</p></div>
      <nav className='flex-1 space-y-1 overflow-y-auto' aria-label='Dashboard sections'>
        {items.map((item) => <button key={item.id} type='button' onClick={() => select(item.id)} aria-current={activeId === item.id ? 'page' : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${activeId === item.id ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-800'}`}><span className='h-5 w-5 shrink-0'>{item.icon}</span>{item.label}</button>)}
      </nav>
      <p className='px-3 pt-4 text-xs text-slate-400'>Need help? Contact TripSangi support.</p>
    </aside>
    <nav className='safe-bottom-nav fixed inset-x-3 z-40 flex items-center justify-around rounded-2xl border border-white/70 bg-white/95 p-2 shadow-[0_12px_40px_rgba(15,23,42,0.22)] backdrop-blur dark:border-gray-700 dark:bg-gray-900/95 md:hidden' aria-label='Quick navigation'>
      {primary.map((item) => <button key={item.id} type='button' onClick={() => select(item.id)} aria-current={activeId === item.id ? 'page' : undefined} className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold ${activeId === item.id ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-gray-400'}`}><span className='h-5 w-5'>{item.icon}</span><span className='max-w-full truncate'>{item.label}</span></button>)}
      {secondary.length > 0 && <div className='relative min-w-0 flex-1'><button type='button' onClick={() => setMoreOpen((open) => !open)} aria-expanded={moreOpen} aria-label='More dashboard sections' className={`flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold ${secondary.some((item) => item.id === activeId) ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-gray-400'}`}><MoreHorizontal className='h-5 w-5' /><span>More</span></button>
        {moreOpen && <div className='absolute bottom-[calc(100%+12px)] right-0 w-56 space-y-1 rounded-2xl border bg-white p-2 shadow-xl dark:border-gray-700 dark:bg-gray-900'>{secondary.map((item) => <button key={item.id} type='button' onClick={() => select(item.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm ${activeId === item.id ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300' : 'text-slate-700 dark:text-gray-200'}`}><span className='h-5 w-5'>{item.icon}</span>{item.label}</button>)}</div>}
      </div>}
    </nav>
  </>;
}
