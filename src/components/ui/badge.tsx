import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium leading-tight tracking-[0.005em] whitespace-nowrap backdrop-blur-md',
  {
    variants: {
      variant: {
        neutral: 'border-white/70 bg-[#E5EBF9]/85 text-[#465379]',
        sage: 'border-[#1A53DD]/20 bg-[#CEDCF4]/80 text-[#060C2E]',
        sky: 'border-[#1A53DD]/22 bg-[#B9CCEF]/65 text-[#060C2E]',
        warm: 'border-[#1A53DD]/22 bg-[#DCE7FC]/85 text-[#1748D1]',
        success: 'border-[#0F6B57]/20 bg-success-soft text-success',
        warning: 'border-[#1A53DD]/22 bg-warning-soft text-warning',
        danger: 'border-[#B43248]/22 bg-danger-soft text-danger',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
