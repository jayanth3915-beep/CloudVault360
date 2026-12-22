import { useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EASE_CALM, fadeUpVariant, viewportOnce } from '@/lib/motion'

const SNAPSHOT_TIMELINE = [
  {
    version: 'v3',
    snapshot: 'SNP-2026-042',
    date: 'Today, 19:18',
    size: '14.8 MB',
    checksum: 'a81e4f02bc91',
    note: 'Updated recovery SLA timeline and appendix tables.',
    excerpt:
      'Target restore verification remains under 90 seconds for active workspace archives, with checksum receipts stored alongside each revision.',
    label: 'Latest',
  },
  {
    version: 'v2',
    snapshot: 'SNP-2026-041',
    date: '3 days ago',
    size: '13.9 MB',
    checksum: '6b3d1e709fa4',
    note: 'Incorporated design review on storage retention overview.',
    excerpt:
      'Introduced a rolling 90-day retention policy across personal and team vaults so deleted or overwritten records stay inspectable.',
    label: 'Verified',
  },
  {
    version: 'v1',
    snapshot: 'SNP-2026-039',
    date: '14 days ago',
    size: '11.4 MB',
    checksum: '2f90ab54d812',
    note: 'Initial working draft uploaded for backup protection.',
    excerpt:
      'Baseline document outlining folder selection, automated snapshot schedules, and non-destructive file restoration.',
    label: 'Baseline',
  },
]

export function RecoveryShowcase() {
  const [selectedVer, setSelectedVer] = useState('v2')
  const selected = SNAPSHOT_TIMELINE.find((s) => s.version === selectedVer) ?? SNAPSHOT_TIMELINE[0]

  return (
    <motion.section
      variants={fadeUpVariant}
      initial="hidden"
      whileInView="visible"
      viewport={viewportOnce}
      className="py-24 sm:py-28 border-t border-border bg-[#CEDCF4]/45 dark:bg-background-secondary"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <div className="lg:col-span-5">
            <h2 className="font-editorial text-4xl sm:text-[46px] font-normal leading-[1.08] tracking-[-0.015em] text-foreground">
              Mistakes don’t have to become{' '}
              <span className="italic text-[#1A53DD]">permanent.</span>
            </h2>
            <p className="mt-5 text-[15.5px] leading-[1.65] text-muted-foreground">
              Step back through clean, timestamped revisions of any file. Compare its note and
              checksum, then recover the exact version you need without touching today’s work.
            </p>
            <div className="mt-8">
              <Button variant="outline" asChild>
                <Link to="/app/recovery">
                  Open Recovery Center
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="lg:col-span-7 glass-panel rounded-3xl p-6 sm:p-8">
            <div className="border-b border-border pb-4 flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-[17px] font-semibold text-foreground">
                Q4_Product_Roadmap_Final.pdf
              </p>
              <span className="font-mono text-[11.5px] text-muted-foreground">
                3 verified revisions
              </span>
            </div>

            <div className="grid grid-cols-3 border-b border-border">
              {SNAPSHOT_TIMELINE.map((item) => {
                const active = item.version === selectedVer
                return (
                  <button
                    key={item.version}
                    type="button"
                    onClick={() => setSelectedVer(item.version)}
                    className={`relative py-4 text-left transition-colors ${
                      active ? 'text-[#1748D1]' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-[14px] font-semibold">{item.version}</span>
                      <span className="hidden sm:inline text-[11.5px] text-muted-foreground">
                        {item.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">{item.date}</p>
                    {active && (
                      <motion.span
                        layoutId="recoveryTimelineRule"
                        transition={{ duration: 0.22, ease: EASE_CALM }}
                        className="absolute bottom-[-1px] left-0 right-4 h-[2.5px] rounded-full bg-[#1A53DD]"
                      />
                    )}
                  </button>
                )
              })}
            </div>

            <motion.div
              key={selected.version}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: EASE_CALM }}
              className="pt-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {selected.snapshot}
                </span>
                <span className="font-mono text-muted-foreground tabular-nums">
                  {selected.size} · SHA {selected.checksum}
                </span>
              </div>

              <p className="font-editorial text-[22px] font-normal leading-snug text-foreground">
                “{selected.note}”
              </p>

              <p className="border-l-2 border-[#1A53DD] pl-5 py-2 text-[14.5px] leading-[1.7] text-muted-foreground bg-white/60 dark:bg-surface-subtle rounded-r-xl">
                {selected.excerpt}
              </p>

              <div className="pt-2 flex items-center justify-between text-[12.5px]">
                <span className="text-muted-foreground">
                  Side-by-side copy keeps current version untouched
                </span>
                <Link
                  to="/app/recovery"
                  className="inline-flex items-center gap-1.5 font-medium text-[#1A53DD] hover:underline"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore {selected.version}
                </Link>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </motion.section>
  )
}
