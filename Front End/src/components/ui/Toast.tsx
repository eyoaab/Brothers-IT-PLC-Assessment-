import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Icon } from './Icon'
import { ToastContext, type ToastTone } from './toastContext'

interface ToastItem {
  id: number
  tone: ToastTone
  message: string
}


export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const notify = useCallback((message: string, tone: ToastTone = 'success') => {
    const id = Date.now() + Math.random()
    setItems((current) => [...current, { id, tone, message }])
    setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), 4000)
  }, [])
  const value = useMemo(() => notify, [notify])
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              'pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lift ring-1 ring-white/10',
              item.tone === 'success' ? 'bg-slate-900' : 'bg-red-600',
            )}
          >
            <Icon name={item.tone === 'success' ? 'check-circle' : 'alert'} className={cn('size-4.5', item.tone === 'success' && 'text-emerald-400')} />
            {item.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
