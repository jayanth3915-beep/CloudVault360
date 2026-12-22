import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CheckCircle2 } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { EASE_CALM } from '@/lib/motion'

interface AuthLayoutProps {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#E5EBF9] dark:bg-background text-foreground">
      {/* Left translucent ice-white form panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-14 bg-white/75 dark:bg-background backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <Link to="/" className="rounded-md focus-visible:outline-[#1A53DD]">
            <Logo />
          </Link>
          <Link
            to="/"
            className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Back to site
          </Link>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: EASE_CALM }}
          className="mx-auto w-full max-w-sm py-12"
        >
          <h1 className="font-editorial text-[36px] sm:text-[42px] font-normal tracking-[-0.015em] leading-[1.08] text-foreground">
            {title}
          </h1>
          <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </motion.div>

        <div className="text-[12px] text-muted-foreground">
          {footer ?? (
            <p>
              Local authentication preview · Ready to connect to a Node.js + Express backend.
            </p>
          )}
        </div>
      </div>

      {/* Right full-bleed icy-blue fluted glass atrium — visual benchmark */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative flex-col justify-between overflow-hidden border-l border-white/60 p-10 xl:p-14">
        <img
          src="/images/auth-ice-atrium.jpg"
          alt="Icy-blue crystalline architectural atrium with tall fluted frosted glass windows"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#060C2E]/42 via-[#1A53DD]/6 to-[#E5EBF9]/24"
        />

        <div className="relative z-10 flex items-center justify-between">
          <span className="glass-floating inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.09em] text-[#060C2E]">
            <span className="h-2 w-2 rounded-full bg-[#1A53DD]" />
            Protected Vault Architecture
          </span>
        </div>

        {/* Floating Apple iOS Liquid Glass snapshot card */}
        <div className="relative z-10 max-w-lg glass-panel rounded-3xl p-6 sm:p-7">
          <h2 className="font-editorial text-[28px] xl:text-[32px] font-normal leading-[1.12] tracking-[-0.012em] text-foreground">
            Quiet assurance for every file{' '}
            <span className="italic text-[#1A53DD]">you rely on.</span>
          </h2>

          <div className="mt-5 divide-y divide-border border-y border-border">
            {[
              { code: 'SNP-2026-042', label: 'Automated Evening Snapshot', meta: '142 files · Verified', active: true },
              { code: 'SNP-2026-041', label: 'Daily Full Workspace Backup', meta: '138 files · Verified', active: false },
            ].map((item) => (
              <div key={item.code} className="flex items-center justify-between gap-4 py-3.5">
                <div className="flex items-center gap-3">
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${item.active ? 'text-[#1A53DD]' : 'text-muted-foreground/75'}`}
                  />
                  <div>
                    <p className="text-[13.5px] font-medium text-foreground">{item.label}</p>
                    <p className="font-mono text-[10.5px] text-muted-foreground">{item.code}</p>
                  </div>
                </div>
                <span className="text-[12px] text-muted-foreground tabular-nums">{item.meta}</span>
              </div>
            ))}
          </div>

          <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
            Icy-blue Liquid Glass clarity with zero hidden credentials in the browser.
          </p>
        </div>
      </div>
    </div>
  )
}
