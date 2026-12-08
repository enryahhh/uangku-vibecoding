import { cva, type VariantProps } from 'class-variance-authority'

export { default as Badge } from './Badge.vue'

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-border bg-muted text-muted-foreground',
        primarySoft: 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground',
        earmark: 'border-earmark-soft-border bg-earmark-soft text-earmark',
        warning: 'border-warning-soft-border bg-warning-soft text-warning',
        destructive: 'border-destructive-soft-border bg-destructive-soft text-destructive',
        outline: 'border-border bg-card text-foreground',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
)

export type BadgeVariants = VariantProps<typeof badgeVariants>
