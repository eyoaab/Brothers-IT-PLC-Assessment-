import { cn } from '@/lib/cn'

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ value: T; label: string }>; value: T; onChange: (value: T) => void }) {
  return (
    <div role="tablist" className="mb-5 inline-flex max-w-full overflow-x-auto rounded-xl bg-slate-200/60 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            'rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-all',
            value === tab.value ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
