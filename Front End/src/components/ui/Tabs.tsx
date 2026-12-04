import { cn } from '@/lib/cn'

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ value: T; label: string }>; value: T; onChange: (value: T) => void }) {
  return (
    <div role="tablist" className="mb-6 flex max-w-full gap-6 overflow-x-auto border-b border-line">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            '-mb-px border-b-2 pb-2.5 text-sm font-medium whitespace-nowrap transition-colors',
            value === tab.value ? 'border-accent text-ink' : 'border-transparent text-dim hover:text-ink',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
