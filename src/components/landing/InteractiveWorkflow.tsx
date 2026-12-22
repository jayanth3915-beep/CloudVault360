import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { EASE_CALM, fadeUpVariant, viewportOnce } from '@/lib/motion'

const WORKFLOW_STEPS = [
  {
    id: 'select',
    step: '01',
    title: 'Choose what matters',
    summary: 'Group documents, research archives, and project folders into structured vaults.',
    detailTitle: 'Folder-level selection without archive clutter',
    detailCopy:
      'Protect active project directories while automatically skipping temporary build caches and duplicate exports.',
    facts: [
      { label: 'Included vaults', value: '5 structured directories' },
      { label: 'Deduplication', value: 'Block-level (saves ~18%)' },
      { label: 'Ignored patterns', value: '*.tmp, .cache, node_modules' },
    ],
    accentRule: 'bg-[#1A53DD]',
  },
  {
    id: 'schedule',
    step: '02',
    title: 'Set a quiet schedule',
    summary: 'Run incremental snapshots hourly, daily, or weekly with clear retention windows.',
    detailTitle: 'Incremental runs that stay out of your way',
    detailCopy:
      'After the first baseline capture, only changed blocks are recorded — keeping nightly snapshots brief and unobtrusive.',
    facts: [
      { label: 'Primary cadence', value: 'Daily at 02:00 local time' },
      { label: 'Retention policy', value: '90 days rolling history' },
      { label: 'Next checkpoint', value: 'Tonight, 02:00' },
    ],
    accentRule: 'bg-[#1748D1]',
  },
  {
    id: 'verify',
    step: '03',
    title: 'Verify every checksum',
    summary: 'Confirm archive integrity automatically so silent corruption never goes unnoticed.',
    detailTitle: 'Continuous integrity ledger',
    detailCopy:
      'Each stored version carries a deterministic checksum fingerprint logged plainly alongside its snapshot status.',
    facts: [
      { label: 'Last audit', value: 'SNP-2026-042 · Passed' },
      { label: 'Method', value: 'Block checksum verification' },
      { label: '30-day health', value: '98.6% verified runs' },
    ],
    accentRule: 'bg-[#B9CCEF]',
  },
  {
    id: 'recover',
    step: '04',
    title: 'Restore with confidence',
    summary: 'Browse points in time and recover a single file, older revision, or entire folder.',
    detailTitle: 'Non-destructive point-in-time recovery',
    detailCopy:
      'Review modification notes and checksums before restoring — side-by-side recovery protects today’s working copy.',
    facts: [
      { label: 'Checkpoints ready', value: '4 verified snapshots' },
      { label: 'Default mode', value: 'Restore into clean path' },
      { label: 'Audit record', value: 'Logged in Recovery History' },
    ],
    accentRule: 'bg-[#1A53DD]',
  },
]

export function InteractiveWorkflow() {
  const [activeId, setActiveId] = useState(WORKFLOW_STEPS[0].id)
  const current = WORKFLOW_STEPS.find((s) => s.id === activeId) ?? WORKFLOW_STEPS[0]

  return (
    <motion.section
      id="workflow"
      variants={fadeUpVariant}
      initial="hidden"
      whileInView="visible"
      viewport={viewportOnce}
      className="py-24 sm:py-28 border-t border-border bg-white/55 dark:bg-background"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-7">
            <h2 className="font-editorial text-4xl sm:text-[46px] font-normal leading-[1.08] tracking-[-0.015em] text-foreground">
              Four quiet stages from{' '}
              <span className="italic text-[#1A53DD]">first upload to recovery.</span>
            </h2>
          </div>
          <div className="lg:col-span-5 lg:text-right">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
              Backup Lifecycle · 01 — 04
            </p>
          </div>
        </div>

        <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <div className="lg:col-span-5 divide-y divide-border border-y border-border">
            {WORKFLOW_STEPS.map((item) => {
              const isActive = item.id === activeId
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveId(item.id)}
                  className="group relative flex w-full items-start gap-5 py-5 text-left transition-colors duration-150"
                >
                  <span
                    className={`mt-0.5 font-mono text-[11.5px] px-2 py-0.5 rounded-full tabular-nums transition-all ${
                      isActive
                        ? 'btn-liquid-primary font-medium'
                        : 'text-[#1A53DD]/75 bg-[#CEDCF4]/60'
                    }`}
                  >
                    {item.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`font-display text-[17px] font-semibold tracking-[-0.018em] transition-colors ${
                        isActive
                          ? 'text-foreground'
                          : 'text-muted-foreground group-hover:text-foreground'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p
                      className={`mt-1.5 text-[14px] leading-relaxed transition-colors ${
                        isActive ? 'text-foreground/80' : 'text-muted-foreground/90'
                      }`}
                    >
                      {item.summary}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="lg:col-span-7 lg:pl-10 lg:border-l lg:border-border">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: EASE_CALM }}
                className="space-y-8"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <span className={`h-[3px] w-10 rounded-full ${current.accentRule}`} />
                    <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                      Stage {current.step}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-2xl sm:text-[30px] font-semibold leading-[1.16] tracking-[-0.025em] text-foreground">
                    {current.detailTitle}
                  </h3>
                  <p className="mt-3.5 max-w-xl text-[15.5px] leading-[1.65] text-muted-foreground">
                    {current.detailCopy}
                  </p>
                </div>

                <dl className="divide-y divide-border border-y border-border">
                  {current.facts.map((fact) => (
                    <div
                      key={fact.label}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-4"
                    >
                      <dt className="text-[13.5px] text-muted-foreground">{fact.label}</dt>
                      <dd className="inline-flex items-center gap-2 text-[14px] font-medium text-foreground">
                        <Check className="h-3.5 w-3.5 text-[#1A53DD]" />
                        {fact.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </motion.section>
  )
}
