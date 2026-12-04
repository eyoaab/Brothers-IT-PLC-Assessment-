export function DateBadge({ value }: { value: string }) {
  const date = new Date(value)
  return (
    <div className="flex w-12 shrink-0 flex-col items-center overflow-hidden rounded-xl bg-white leading-tight shadow-sm ring-1 ring-slate-200">
      <span className="w-full bg-brand-600 py-0.5 text-center text-[10px] font-bold tracking-wide text-white uppercase">
        {date.toLocaleString(undefined, { month: 'short' })}
      </span>
      <span className="py-1 text-lg font-bold text-slate-900">{date.getDate()}</span>
    </div>
  )
}
