import { useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EASE_CALM, fadeUpVariant, viewportOnce } from '@/lib/motion'

type PreviewTab = 'overview' | 'files' | 'snapshots'

const PREVIEW_TABS: Array<{ id: PreviewTab; label: string }> = [
  { id: 'overview', label: 'Archive Overview' },
  { id: 'files', label: 'File Register' },
  { id: 'snapshots', label: 'Snapshots' },
]

export function ProductPreview() {
  const [tab, setTab] = useState<PreviewTab>('overview')

  return (
    <motion.section
      id="product"
      variants={fadeUpVariant}
      initial="hidden"
      whileInView="visible"
      viewport={viewportOnce}
      className="py-24 sm:py-28 border-t border-border bg-white/60 dark:bg-background"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="font-editorial text-4xl sm:text-[46px] font-normal leading-[1.08] tracking-[-0.015em] text-foreground">
              Designed to feel quiet,{' '}
              <span className="italic text-[#1A53DD]">even at scale.</span>
            </h2>
          </div>

          <p className="max-w-xs text-[13.5px] leading-relaxed text-muted-foreground md:text-right">
            Translucent icy-blue Liquid Glass controls float above crisp content sheets so daily
            work remains effortless to read.
          </p>
        </div>

        {/* Framed Icy-Blue Optical Glass photograph backdrop */}
        <div className="relative mt-11 overflow-hidden rounded-3xl border border-white/80 p-4 sm:p-8 lg:p-11 shadow-[var(--shadow-soft)]">
          <img
            src="/images/editorial-ice-glass.jpg"
            alt="Layered translucent ribbed icy-blue optical glass resting on pale frosted stone"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#E5EBF9]/52 via-[#CEDCF4]/22 to-[#E5EBF9]/48 dark:from-[#060C2E]/84 dark:via-[#060C2E]/68 dark:to-[#060C2E]/88"
          />

          <div className="relative z-10 space-y-4">
            {/* Floating Liquid Glass toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="glass-toolbar inline-flex items-center gap-1 rounded-full p-1">
                {PREVIEW_TABS.map((item) => {
                  const active = tab === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`relative rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                        active ? 'text-white' : 'text-foreground/80 hover:text-foreground'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="platformGlassTab"
                          transition={{ duration: 0.22, ease: EASE_CALM }}
                          className="btn-liquid-primary absolute inset-0"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  )
                })}
              </div>

              <span className="glass-floating hidden sm:inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium text-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-[#1A53DD]" />
                Checksum-verified · Local simulation
              </span>
            </div>

            {/* Crisp white translucent glass sheet */}
            <div className="rounded-2xl border border-white/85 bg-white/92 dark:bg-surface p-6 sm:p-9 shadow-[var(--shadow-panel)] backdrop-blur-md">
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: EASE_CALM }}
              >
                {tab === 'overview' && (
                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-4 pb-6 border-b border-border">
                      <div>
                        <h3 className="font-display text-xl font-semibold text-foreground">
                          Northstar Archive — Health Summary
                        </h3>
                        <p className="mt-1 text-[13px] text-muted-foreground">
                          Last verified snapshot completed 2 hours ago
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-success">
                        <ShieldCheck className="h-4 w-4" />
                        98.6% Healthy
                      </span>
                    </div>

                    <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-8">
                      {[
                        { label: 'Storage used', value: '8.4 GB', sub: '3.4% of 250 GB quota' },
                        { label: 'Protected files', value: '142', sub: 'Across 5 structured folders' },
                        { label: 'Next scheduled run', value: '02:00', sub: 'Daily incremental snapshot' },
                      ].map((metric) => (
                        <div key={metric.label}>
                          <p className="text-[12.5px] text-muted-foreground">{metric.label}</p>
                          <p className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-foreground tabular-nums">
                            {metric.value}
                          </p>
                          <p className="mt-1 text-[12.5px] text-muted-foreground">{metric.sub}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-9 pt-6 border-t border-border">
                      <div className="flex items-center justify-between text-[12px] text-muted-foreground mb-4">
                        <span>Recent snapshot activity (12 runs)</span>
                        <span className="font-mono">Avg duration: 2m 44s</span>
                      </div>
                      <div className="flex items-end gap-2 h-16">
                        {[42, 68, 54, 82, 60, 90, 74, 66, 84, 78, 92, 70].map((val, idx) => (
                          <div
                            key={idx}
                            className={`flex-1 rounded-[4px] transition-colors ${
                              idx === 10
                                ? 'bg-gradient-to-t from-[#1748D1] to-[#1A53DD]'
                                : 'bg-[#CEDCF4] hover:bg-[#1A53DD]/70'
                            }`}
                            style={{ height: `${val}%` }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'files' && (
                  <div>
                    <div className="pb-4 border-b border-border flex items-baseline justify-between">
                      <h3 className="font-display text-xl font-semibold text-foreground">
                        File Register
                      </h3>
                      <span className="text-[12px] text-muted-foreground">Sorted by name</span>
                    </div>
                    <div className="divide-y divide-border">
                      {[
                        { name: 'Client Projects', meta: 'Folder · 1.8 GB', status: 'Backed up', time: '2h ago' },
                        { name: 'Finance & Tax', meta: 'Folder · 428 MB', status: 'Backed up', time: '2h ago' },
                        { name: 'Q4_Product_Roadmap_Final.pdf', meta: 'PDF · 14.8 MB · v3', status: 'Backed up', time: '1h ago' },
                        { name: 'dynamodb_metadata_schema.ts', meta: 'Code · 42 KB', status: 'Pending', time: '3h ago' },
                      ].map((row) => (
                        <div
                          key={row.name}
                          className="flex items-center justify-between gap-4 py-4 text-[13.5px]"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-foreground truncate">{row.name}</p>
                            <p className="text-[12px] text-muted-foreground">{row.meta}</p>
                          </div>
                          <div className="flex items-center gap-6 shrink-0">
                            <span
                              className={`text-[12px] font-medium ${
                                row.status === 'Backed up' ? 'text-success' : 'text-warning'
                              }`}
                            >
                              {row.status}
                            </span>
                            <span className="text-[12px] text-muted-foreground hidden sm:inline tabular-nums">
                              {row.time}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {tab === 'snapshots' && (
                  <div>
                    <div className="pb-4 border-b border-border flex items-baseline justify-between">
                      <h3 className="font-display text-xl font-semibold text-foreground">
                        Verified Snapshots
                      </h3>
                      <span className="font-mono text-[11.5px] text-muted-foreground">
                        90-day retention
                      </span>
                    </div>
                    <div className="divide-y divide-border">
                      {[
                        { code: 'SNP-2026-042', label: 'Latest Evening Snapshot', count: '142 items', date: 'Today, 19:18' },
                        { code: 'SNP-2026-041', label: 'Yesterday Full Backup', count: '138 items', date: 'Yesterday, 02:14' },
                        { code: 'SNP-2026-039', label: 'Pre-Release Checkpoint', count: '134 items', date: '4 days ago' },
                      ].map((snap) => (
                        <div
                          key={snap.code}
                          className="flex flex-wrap items-center justify-between gap-3 py-4"
                        >
                          <div className="flex items-center gap-3.5">
                            <CheckCircle2 className="h-4 w-4 text-[#1A53DD] shrink-0" />
                            <div>
                              <p className="text-[14px] font-medium text-foreground">{snap.label}</p>
                              <p className="font-mono text-[11.5px] text-muted-foreground">
                                {snap.code} · {snap.count}
                              </p>
                            </div>
                          </div>
                          <span className="text-[12.5px] text-muted-foreground tabular-nums">
                            {snap.date}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>

              <div className="mt-7 pt-5 border-t border-border flex flex-wrap items-center justify-between gap-3">
                <span className="text-[12.5px] text-muted-foreground">
                  Explore the full interactive workspace with realistic sample data.
                </span>
                <Button size="sm" asChild>
                  <Link to="/app">
                    Open Live Workspace
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  )
}
