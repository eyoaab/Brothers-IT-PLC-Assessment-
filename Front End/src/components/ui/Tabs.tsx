import { cn } from '@/lib/cn'

/** Segmented tabs: grey pills, the selected one filled. */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ value: T; label: string }>; value: T; onChange: (value: T) => void }) {
  return (
    <div role="tablist" className="mb-5 flex max-w-full gap-1.5 overflow-x-auto">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            'h-8 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors',
            value === tab.value ? 'bg-ink font-medium text-canvas' : 'bg-muted text-dim hover:text-ink',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
