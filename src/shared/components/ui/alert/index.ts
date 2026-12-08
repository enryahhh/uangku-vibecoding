import { cva, type VariantProps } from 'class-variance-authority'

export { default as Alert } from './Alert.vue'
export { default as AlertTitle } from './AlertTitle.vue'
export { default as AlertDescription } from './AlertDescription.vue'

export const alertVariants = cva(
  'relative w-full rounded-xl border p-3.5 text-sm flex items-start gap-2.5',
  {
    variants: {
      variant: {
        default: 'border-border bg-muted text-foreground',
        primary: 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground',
        earmark: 'border-earmark-soft-border bg-earmark-soft text-earmark',
        warning: 'border-warning-soft-border bg-warning-soft text-warning',
        destructive: 'border-destructive-soft-border bg-destructive-soft text-destructive',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export type AlertVariants = VariantProps<typeof alertVariants>
