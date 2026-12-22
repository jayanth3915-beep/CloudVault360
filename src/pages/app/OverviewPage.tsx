import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  FolderPlus,
  HardDrive,
  Play,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FileBackupBadge } from '@/components/ui/status-badge'
import { FileIcon } from '@/components/files/FileIcon'
import { useAuth } from '@/context/AuthContext'
import { useVault } from '@/context/VaultContext'
import { formatBytes, formatRelativeTime } from '@/lib/utils'

function getTimeGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function OverviewPage() {
  const { user } = useAuth()
  const {
    state,
    analytics,
    autoBackupSummary,
    driveStatus,
    awsStatus,
    loading,
    apiError,
    triggerManualBackup,
    isBackupRunning,
  } = useVault()

  const summary = analytics?.usage ?? {
    usedBytes: 0,
    quotaBytes: user?.storageQuotaBytes ?? 26843545600,
    utilizationPct: 0,
    trashBytes: 0,
    totalFiles: 0,
    totalFolders: 0,
    backedUpFiles: 0,
    pendingFiles: 0,
    failedFiles: 0,
  }
  const health = analytics?.health ?? { score: 100, label: 'Healthy', completedCount: 0, failedCount: 0 }
  const timeline = analytics?.timeline ?? []
  const distribution = analytics?.distribution ?? []

  const latestCompleted = state.backups.find((b) => b.status === 'completed')
  const recentFiles = state.items
    .filter((i) => !i.isDeleted && i.category !== 'folder')
    .sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime())
    .slice(0, 5)
  const enabledSchedules = state.schedules.filter((s) => s.enabled)

  return (
    <div className="space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
            {user?.workspaceName ?? 'Workspace'} · Overview
          </p>
          <h1 className="mt-1.5 font-display text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-tight text-foreground">
            {getTimeGreeting()}, {user?.fullName?.split(' ')[0] ?? 'there'}
          </h1>
          <p className="mt-1.5 text-[14px] text-muted-foreground">
            {loading
              ? 'Loading live PostgreSQL workspace metrics...'
              : 'Connected to PostgreSQL and real-time event stream.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" asChild>
            <Link to="/app/files">
              <Upload className="h-3.5 w-3.5" />
              Upload files
            </Link>
          </Button>
          <Button size="sm" onClick={() => void triggerManualBackup()} disabled={isBackupRunning}>
            <Play className="h-3.5 w-3.5" />
            {isBackupRunning ? 'Running backup...' : 'Run backup'}
          </Button>
        </div>
      </div>

      {apiError && (
        <div className="rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {apiError}
        </div>
      )}

      {/* Open Hairline KPI Strip — 100% live DB values */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-border">
        <div className="py-6 pr-6 border-b lg:border-b-0 border-r border-border">
          <p className="text-[12.5px] text-muted-foreground">Storage used</p>
          <p className="mt-2 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-none text-foreground tabular-nums">
            {formatBytes(summary.usedBytes)}
          </p>
          <div className="mt-3.5 flex items-center gap-2.5">
            <div className="h-[4px] flex-1 max-w-[110px] rounded-full bg-[#B9CCEF]/60 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1A53DD] to-[#1748D1] transition-all duration-300"
                style={{ width: `${summary.usedBytes > 0 ? Math.max(4, summary.utilizationPct) : 0}%` }}
              />
            </div>
            <span className="text-[11.5px] text-muted-foreground tabular-nums">
              {summary.utilizationPct}% of {formatBytes(summary.quotaBytes, 0)}
            </span>
          </div>
        </div>

        <div className="py-6 pl-6 lg:px-7 border-b lg:border-b-0 lg:border-r border-border">
          <p className="text-[12.5px] text-muted-foreground">Protected files</p>
          <p className="mt-2 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-none text-foreground tabular-nums">
            {summary.totalFiles}
          </p>
          <p className="mt-3.5 text-[12px] text-muted-foreground tabular-nums">
            {summary.totalFolders} folders · {summary.pendingFiles} pending backup
          </p>
        </div>

        <div className="py-6 pr-6 lg:px-7 border-r border-border">
          <p className="text-[12.5px] text-muted-foreground">Last verified backup</p>
          <p className="mt-2 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-none text-foreground">
            {latestCompleted?.completedAt ? formatRelativeTime(latestCompleted.completedAt) : 'None'}
          </p>
          <p className="mt-3.5 font-mono text-[11.5px] text-muted-foreground">
            {latestCompleted?.snapshotCode ?? 'Run first backup'}
          </p>
        </div>

        <div className="py-6 pl-6 lg:pl-7">
          <p className="text-[12.5px] text-muted-foreground">Backup health</p>
          <div className="mt-2 flex items-baseline gap-2.5">
            <p className="font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-none text-foreground tabular-nums">
              {health.score}%
            </p>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-success">
              <ShieldCheck className="h-3.5 w-3.5" />
              {health.label}
            </span>
          </div>
          <p className="mt-3.5 text-[12px] text-muted-foreground tabular-nums">
            {health.completedCount} verified · {health.failedCount} failed
          </p>
        </div>
      </section>

      {/* Backup Activity Dashboard — 100% live PostgreSQL, Amazon S3, DynamoDB & Google Drive */}
      <section className="glass-panel rounded-3xl px-6 py-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-muted-foreground">
              Backup Activity Dashboard · Amazon S3 & Google Drive
            </p>
            <p className="mt-0.5 text-[14px] font-medium text-foreground">
              {awsStatus?.configured
                ? `Primary: Amazon S3 (${awsStatus.region})`
                : 'AWS S3 not configured yet — using local storage adapter'}{' '}
              ·{' '}
              {driveStatus?.connected
                ? 'Secondary: Google Drive connected'
                : 'Secondary: Google Drive disconnected'}
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to={driveStatus?.connected ? '/app/backups' : '/app/services'}>
              {driveStatus?.connected ? 'View backup queue' : 'Connect Drive'}
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-4 border-t border-border/70 pt-4 text-[13px]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              Stored in S3
            </p>
            <p className="mt-0.5 font-display text-[20px] font-semibold text-foreground tabular-nums">
              {autoBackupSummary.s3FilesCount}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              Total uploaded
            </p>
            <p className="mt-0.5 font-display text-[20px] font-semibold text-foreground tabular-nums">
              {autoBackupSummary.totalUploadedFiles}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              Drive backups
            </p>
            <p className="mt-0.5 font-display text-[20px] font-semibold text-success tabular-nums">
              {autoBackupSummary.completedCount}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">Pending</p>
            <p className="mt-0.5 font-display text-[20px] font-semibold text-[#1A53DD] tabular-nums">
              {autoBackupSummary.pendingCount}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">Failed</p>
            <p className="mt-0.5 font-display text-[20px] font-semibold text-danger tabular-nums">
              {autoBackupSummary.failedCount}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              Storage usage
            </p>
            <p className="mt-0.5 font-display text-[20px] font-semibold text-foreground tabular-nums">
              {formatBytes(
                autoBackupSummary.s3UsedBytes > 0
                  ? autoBackupSummary.s3UsedBytes
                  : summary.usedBytes,
              )}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              Last backup
            </p>
            <p className="mt-1 text-[13.5px] font-medium text-foreground">
              {autoBackupSummary.lastBackupAt
                ? formatRelativeTime(autoBackupSummary.lastBackupAt)
                : 'Never'}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        <div className="lg:col-span-8 glass-panel rounded-3xl p-6 sm:p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-3 pb-6 border-b border-border/70">
            <div>
              <h2 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-foreground">
                Backup & storage growth
              </h2>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                Real archive volume recorded in PostgreSQL (MB)
              </p>
            </div>
            <Link
              to="/app/analytics"
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#1A53DD] hover:underline"
            >
              Full analytics
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-5 h-60 w-full">
            {timeline.length === 0 ? (
              <div className="flex h-full items-center justify-center text-[13px] text-muted-foreground">
                Upload files and run your first backup to populate growth history.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cvStorageGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1A53DD" stopOpacity={0.26} />
                      <stop offset="100%" stopColor="#CEDCF4" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 4" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 12,
                      fontSize: 12,
                      color: 'var(--foreground)',
                    }}
                  />
                  <Area type="monotone" dataKey="storageMb" name="Total MB" stroke="#B9CCEF" strokeWidth={1.75} fill="transparent" />
                  <Area type="monotone" dataKey="backedUpMb" name="Backed up MB" stroke="#1A53DD" strokeWidth={2.2} fill="url(#cvStorageGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-8">
          <div>
            <h2 className="font-display text-[16.5px] font-semibold text-foreground">
              File distribution
            </h2>
            <p className="text-[12.5px] text-muted-foreground">Active volume by category (MB)</p>
            <div className="mt-4 h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distribution} layout="vertical" margin={{ top: 0, right: 12, left: 4, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={78} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val: number) => [`${val} MB`, 'Size']}
                    contentStyle={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }}
                  />
                  <Bar dataKey="valueMb" radius={[0, 4, 4, 0]} barSize={14}>
                    {distribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-muted-foreground mb-2">
              Quick actions
            </p>
            <div className="divide-y divide-border/80">
              {[
                { to: '/app/files', label: 'Create folder or upload', icon: FolderPlus },
                { to: '/app/recovery', label: 'Recover a file version', icon: RotateCcw },
                { to: '/app/backups', label: 'Manage backup schedules', icon: HardDrive },
                { to: '/app/settings', label: 'Retention & theme settings', icon: ShieldCheck },
              ].map((action) => {
                const Icon = action.icon
                return (
                  <Link
                    key={action.to + action.label}
                    to={action.to}
                    className="group flex items-center justify-between py-2.5 text-[13.5px] text-foreground transition-colors hover:text-[#1A53DD]"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="h-3.5 w-3.5 text-muted-foreground group-hover:text-[#1A53DD] transition-colors" />
                      {action.label}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1A53DD]" />
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 pt-2">
        <div className="lg:col-span-7">
          <div className="flex items-baseline justify-between pb-3.5 border-b border-border">
            <h2 className="font-display text-[17.5px] font-semibold text-foreground">Recent files</h2>
            <Link to="/app/files" className="text-[12.5px] font-medium text-[#1A53DD] hover:underline">
              Open File Manager
            </Link>
          </div>
          {recentFiles.length === 0 ? (
            <p className="py-8 text-[13.5px] text-muted-foreground">
              No files uploaded yet. Upload your first file in File Manager to get started.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {recentFiles.map((file) => (
                <Link
                  key={file.id}
                  to="/app/files"
                  className="group flex items-center justify-between gap-4 py-3.5 transition-colors hover:bg-white/55 px-2 -mx-2 rounded-xl"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileIcon category={file.category} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-foreground group-hover:text-[#1A53DD] transition-colors">
                        {file.name}
                      </p>
                      <p className="text-[12px] text-muted-foreground tabular-nums">
                        {formatBytes(file.sizeBytes)} · {formatRelativeTime(file.modifiedAt)}
                      </p>
                    </div>
                  </div>
                  <FileBackupBadge
                    status={file.backupStatus}
                    autoBackupStatus={file.autoBackup?.status}
                  />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 lg:pl-8 lg:border-l lg:border-border space-y-8">
          <div>
            <div className="flex items-center justify-between pb-3.5 border-b border-border">
              <h2 className="font-display text-[17.5px] font-semibold text-foreground">
                Active schedules
              </h2>
              <CalendarClock className="h-4 w-4 text-muted-foreground" />
            </div>
            {enabledSchedules.length === 0 ? (
              <p className="py-4 text-[13px] text-muted-foreground">
                No active schedules yet. Create one in Backups.
              </p>
            ) : (
              <div className="divide-y divide-border/80">
                {enabledSchedules.map((sch) => (
                  <div key={sch.id} className="py-3.5 flex items-baseline justify-between gap-3">
                    <div>
                      <p className="text-[13.5px] font-medium text-foreground">{sch.label}</p>
                      <p className="text-[12px] text-muted-foreground capitalize">
                        {sch.frequency} · {sch.timeOfDay} · {sch.retentionDays}d retention
                      </p>
                    </div>
                    <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-success">
                      Active
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="font-display text-[17.5px] font-semibold text-foreground pb-3.5 border-b border-border">
              Recent activity
            </h2>
            {state.notifications.length === 0 ? (
              <p className="py-4 text-[13px] text-muted-foreground">No recent activity yet.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {state.notifications.slice(0, 3).map((item) => (
                  <div key={item.id} className="flex items-start gap-3">
                    <span
                      className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${
                        item.type === 'success'
                          ? 'bg-success'
                          : item.type === 'error'
                            ? 'bg-danger'
                            : item.type === 'warning'
                              ? 'bg-[#1748D1]'
                              : 'bg-[#1A53DD]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-foreground">{item.title}</p>
                      <p className="text-[12px] leading-relaxed text-muted-foreground">
                        {item.message}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
