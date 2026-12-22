import { cn } from '@/lib/utils'

interface LogoProps {
  className?: string
  showWordmark?: boolean
  inverted?: boolean
  size?: 'sm' | 'md' | 'lg'
}

export function Logo({ className, showWordmark = true, inverted = false, size = 'md' }: LogoProps) {
  const dims = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8'
  const textSize = size === 'sm' ? 'text-[15px]' : size === 'lg' ? 'text-[20px]' : 'text-[16px]'

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(dims, 'shrink-0')}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cvLogoGlass" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={inverted ? '#E5EBF9' : '#2E66EE'} />
            <stop offset="100%" stopColor={inverted ? '#B9CCEF' : '#1748D1'} />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="10" fill="url(#cvLogoGlass)" />
        <rect
          x="7.5"
          y="7.5"
          width="21"
          height="21"
          rx="5"
          stroke={inverted ? '#060C2E' : '#E5EBF9'}
          strokeWidth="1.6"
        />
        <path
          d="M18 11.5V24.5M11.5 18H24.5"
          stroke={inverted ? '#1A53DD' : '#B9CCEF'}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle
          cx="18"
          cy="18"
          r="4.2"
          fill={inverted ? '#E5EBF9' : '#1748D1'}
          stroke={inverted ? '#060C2E' : '#E5EBF9'}
          strokeWidth="1.6"
        />
        <circle
          cx="18"
          cy="18"
          r="1.35"
          fill={inverted ? '#1A53DD' : '#E5EBF9'}
        />
      </svg>
      {showWordmark && (
        <span
          className={cn(
            'font-display font-semibold tracking-[-0.025em] leading-none',
            textSize,
            inverted ? 'text-[#E5EBF9]' : 'text-foreground',
          )}
        >
          CloudVault{' '}
          <span className={cn('font-semibold', inverted ? 'text-[#B9CCEF]' : 'text-[#1A53DD]')}>
            360
          </span>
        </span>
      )}
    </span>
  )
}
