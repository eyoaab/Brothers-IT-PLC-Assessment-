import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent font-semibold text-accent-fg hover:bg-accent-hover disabled:bg-muted disabled:text-dim',
  // Grey fill, no border: the default for everything that is not the main action.
  secondary: 'bg-muted text-ink hover:bg-line-strong disabled:text-dim',
  ghost: 'text-dim hover:bg-muted hover:text-ink disabled:opacity-50',
  danger: 'bg-danger-soft text-danger hover:bg-danger hover:text-white disabled:opacity-50',
  success: 'bg-success font-semibold text-white hover:opacity-90 disabled:bg-muted disabled:text-dim',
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
