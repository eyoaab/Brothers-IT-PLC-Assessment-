import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-accent text-accent-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] hover:bg-accent-hover disabled:bg-muted disabled:text-dim disabled:shadow-none',
  secondary: 'border border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2 disabled:text-dim',
  ghost: 'text-dim hover:bg-muted hover:text-ink disabled:opacity-50',
  danger: 'border border-line bg-surface text-danger hover:border-danger/40 hover:bg-danger-soft disabled:opacity-50',
  success: 'bg-success text-surface hover:opacity-90 disabled:bg-muted disabled:text-dim',
}

const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  lg: 'h-10 px-5 text-sm gap-2',
}

export interface StyleProps {
  variant?: Variant
  size?: Size
  block?: boolean
}

export function buttonClass({ variant = 'primary', size = 'md', block }: StyleProps = {}, extra?: string): string {
  return cn(
    'inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors duration-150',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    'disabled:cursor-not-allowed',
    VARIANTS[variant],
    SIZES[size],
    block && 'w-full',
    extra,
  )
}
