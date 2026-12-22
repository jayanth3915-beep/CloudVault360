import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A53DD] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        // Apple iOS Liquid Glass primary pill button (translucent royal cobalt glass, NOT flat solid blue)
        default: 'btn-liquid-primary',
        // Midnight Navy Liquid Glass button for high-contrast editorial moments
        dark: 'btn-liquid-navy',
        // Frosted Ice-White Liquid Glass secondary pill button
        outline: 'btn-liquid-secondary',
        secondary:
          'btn-liquid-secondary bg-[#CEDCF4]/75 text-[#060C2E]',
        ghost:
          'text-muted-foreground hover:text-foreground hover:bg-[#CEDCF4]/55 rounded-full active:scale-[0.97]',
        destructive:
          'bg-danger/90 text-white border border-white/30 backdrop-blur-md shadow-[0_8px_20px_-8px_rgba(180,50,72,0.45)] hover:bg-danger active:scale-[0.975]',
        link:
          'text-[#1A53DD] underline decoration-[#B9CCEF] underline-offset-4 hover:decoration-[#1A53DD] px-0 h-auto rounded-none',
      },
      size: {
        default: 'h-9.5 px-4.5 py-2',
        sm: 'h-8.5 px-3.5 text-[13px]',
        lg: 'h-11.5 px-6.5 text-[15px]',
        icon: 'h-9 w-9 p-0',
        'icon-sm': 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'

export { buttonVariants }
