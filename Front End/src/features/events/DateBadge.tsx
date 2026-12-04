export function DateBadge({ value }: { value: string }) {
  const date = new Date(value)
  return (
    <div className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-slate-200 bg-white py-1 leading-tight">
      <span className="text-[10px] font-semibold tracking-wide text-red-600 uppercase">
        {date.toLocaleString(undefined, { month: 'short' })}
      </span>
      <span className="text-lg font-semibold text-slate-900">{date.getDate()}</span>
    </div>
  )
}
