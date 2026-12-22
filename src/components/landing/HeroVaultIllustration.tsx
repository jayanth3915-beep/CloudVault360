import { useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowUpRight, CheckCircle2, FileSpreadsheet, FileText, Folder, RotateCcw } from 'lucide-react'
import { EASE_CALM } from '@/lib/motion'

const ARCHIVE_ENTRIES = [
  {
    id: 'roadmap',
    index: '01',
    name: 'Q4_Product_Roadmap_Final.pdf',
    location: 'Workspace / Planning',
    size: '14.8 MB',
    updated: '2h ago',
    checksum: 'a81e · 4f02 · bc91',
    snapshot: 'SNP-2026-042',
    icon: FileText,
    versions: [
      { rev: 'v3', note: 'Updated recovery SLA timeline', time: 'Today, 19:18', current: true },
      { rev: 'v2', note: 'Revised storage retention table', time: '3 days ago', current: false },
    ],
  },
  {
    id: 'budget',
    index: '02',
    name: 'Annual_Operating_Budget_2026.xlsx',
    location: 'Finance & Tax',
    size: '4.6 MB',
    updated: '4h ago',
    checksum: '71c3 · e20f · a649',
    snapshot: 'SNP-2026-042',
    icon: FileSpreadsheet,
    versions: [
      { rev: 'v2', note: 'Reconciled Q3 archive invoices', time: 'Today, 17:04', current: true },
      { rev: 'v1', note: 'Baseline FY2026 projections', time: '30 days ago', current: false },
    ],
  },
  {
    id: 'projects',
    index: '03',
    name: 'Client Projects',
    location: '18 protected items',
    size: '1.8 GB',
    updated: '2h ago',
    checksum: 'f4a9 · 2c1b · 7e0d',
    snapshot: 'SNP-2026-042',
    icon: Folder,
    versions: [
      { rev: 'v12', note: 'Nightly incremental mirror', time: 'Today, 19:18', current: true },
      { rev: 'v11', note: 'Pre-release design token archive', time: '2 days ago', current: false },
    ],
  },
]

export function HeroVaultIllustration() {
  const [selectedId, setSelectedId] = useState('roadmap')
  const selected = ARCHIVE_ENTRIES.find((e) => e.id === selectedId) ?? ARCHIVE_ENTRIES[0]

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.1, ease: EASE_CALM }}
      className="relative w-full"
    >
      {/* Floating Apple iOS Icy-Blue Liquid Glass archival folio */}
      <div className="glass-panel relative rounded-3xl overflow-hidden">
        <div className="flex items-baseline justify-between gap-4 border-b border-border px-6 py-4 bg-white/55 dark:bg-transparent">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Vault Register · Active Archive
            </p>
            <p className="mt-1 font-display text-[15px] font-semibold text-foreground">
              Northstar Studio — {selected.snapshot}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#CEDCF4]/85 border border-white/80 px-2.5 py-0.5 text-[11px] font-medium text-[#1748D1] shrink-0">
            <CheckCircle2 className="h-3 w-3" />
            Verified
          </span>
        </div>

        <div className="divide-y divide-border bg-white/78 dark:bg-surface/75">
          {ARCHIVE_ENTRIES.map((entry) => {
            const Icon = entry.icon
            const active = entry.id === selectedId
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSelectedId(entry.id)}
                className={`group flex w-full items-center gap-4 px-6 py-3.5 text-left transition-colors duration-150 ${
                  active
                    ? 'bg-[#CEDCF4]/55 dark:bg-[#1A53DD]/22'
                    : 'hover:bg-[#E5EBF9]/70 dark:hover:bg-surface-muted'
                }`}
              >
                <span className="font-mono text-[11px] text-[#1A53DD]/70 w-5 shrink-0 tabular-nums">
                  {entry.index}
                </span>
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    active ? 'text-[#1A53DD]' : 'text-muted-foreground group-hover:text-foreground'
                  }`}
                  strokeWidth={1.7}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-foreground">
                    {entry.name}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-muted-foreground">{entry.location}</p>
                </div>
                <div className="hidden sm:block text-right shrink-0">
                  <p className="text-[12px] font-medium text-foreground tabular-nums">
                    {entry.size}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{entry.updated}</p>
                </div>
              </button>
            )
          })}
        </div>

        <div className="border-t border-border bg-[#E5EBF9]/60 dark:bg-surface-subtle px-6 py-4.5">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              Revision trail — {selected.name.split('_')[0]}
            </span>
            <span className="font-mono text-[10.5px] text-foreground/80">
              SHA {selected.checksum}
            </span>
          </div>

          <div className="mt-2.5 space-y-2">
            {selected.versions.map((v) => (
              <motion.div
                key={`${selected.id}-${v.rev}`}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, ease: EASE_CALM }}
                className="flex items-center justify-between gap-4 text-[12px]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                      v.current
                        ? 'bg-[#1A53DD]/14 text-[#1748D1] border border-[#1A53DD]/20'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {v.rev}
                  </span>
                  <span className="truncate text-foreground/85">{v.note}</span>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                  {v.time}
                </span>
              </motion.div>
            ))}
          </div>

          <div className="mt-3.5 pt-3 border-t border-border flex items-center justify-between text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <RotateCcw className="h-3.5 w-3.5 text-[#1A53DD]" />
              Non-destructive restore ready
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-[#1748D1]">
              Inspect vault
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
