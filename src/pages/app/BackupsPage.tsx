import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import {
  CalendarClock,
  CheckCircle2,
  CloudUpload,
  Eye,
  Info,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { AutoBackupStatusBadge, BackupRunBadge } from '@/components/ui/status-badge'
import { useVault } from '@/context/VaultContext'
import { awsService } from '@/services/aws.service'
import { formatBytes, formatDateTime, formatRelativeTime } from '@/lib/utils'
import type { BackupJob, BackupSchedule } from '@/types'

export function BackupsPage() {
  const {
    state,
    autoBackupJobs,
    autoBackupSummary,
    driveStatus,
    awsStatus,
    isBackupRunning,
    backupProgress,
    triggerManualBackup,
    retryAutoJob,
    reconcileDriveBackups,
    refreshAll,
    toggleSchedule,
    addSchedule,
    deleteSchedule,
  } = useVault()
  const [reconciling, setReconciling] = useState(false)
  const [reconcilingDynamo, setReconcilingDynamo] = useState(false)

  const handleReconcileDynamo = async () => {
    setReconcilingDynamo(true)
    try {
      const res = await awsService.reconcileDynamo()
      toast.success(`Synced ${res.syncedCount} item(s) to DynamoDB`)
      await refreshAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'DynamoDB reconciliation failed')
    } finally {
      setReconcilingDynamo(false)
    }
  }

  const handleReconcile = async () => {
    setReconciling(true)
    try {
      await reconcileDriveBackups()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reconcile with Google Drive')
    } finally {
      setReconciling(false)
    }
  }

  const [selectedJob, setSelectedJob] = useState<BackupJob | null>(null)
  const [newScheduleOpen, setNewScheduleOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [frequency, setFrequency] = useState<BackupSchedule['frequency']>('daily')
  const [timeOfDay, setTimeOfDay] = useState('03:00')
  const [retentionDays, setRetentionDays] = useState(60)

  const handleAddSchedule = (e: React.FormEvent) => {
    e.preventDefault()
    if (!label.trim()) return
    addSchedule({
      label: label.trim(),
      frequency,
      timeOfDay,
      retentionDays,
      enabled: true,
      includePaths: ['/Client Projects', '/Finance & Tax'],
    })
    setLabel('')
    setNewScheduleOpen(false)
  }

  return (
    <div className="space-y-6">
      {/* Contextual Strata Atmospheric Banner + Actions */}
      <div className="relative overflow-hidden rounded-3xl border border-white/80 shadow-[var(--shadow-soft)]">
        <img
          src="/images/vault-ice-strata.jpg"
          alt="Aligned crystalline slabs of ice-white, powder-blue, and periwinkle optical glass"
          className="absolute inset-0 h-full w-full object-cover object-right"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#E5EBF9]/95 via-[#E5EBF9]/76 to-[#CEDCF4]/22 dark:from-[#060C2E]/94 dark:via-[#060C2E]/82 dark:to-[#060C2E]/45"
        />
        <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
              Protection · Snapshots
            </p>
            <h1 className="mt-1.5 font-display text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-tight text-foreground">
              Backups
            </h1>
            <p className="mt-1.5 max-w-lg text-[14px] text-foreground/78">
              Monitor snapshot history, manage automated schedules, and trigger manual checkpoints.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="glass-floating border-border"
              onClick={() => setNewScheduleOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              New schedule
            </Button>
            <Button size="sm" onClick={() => void triggerManualBackup()} disabled={isBackupRunning}>
              {isBackupRunning ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  Backup running...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Run backup now
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2.5 border-l-2 border-[#1A53DD] pl-4 py-1 text-[13px] text-muted-foreground">
        <Info className="h-4 w-4 mt-0.5 shrink-0 text-[#1A53DD]" />
        <p>
          Backups create <strong className="text-foreground">real versioned copies on disk</strong>{' '}
          through the modular Local Storage Adapter and record SHA-256 checksums in PostgreSQL.
          {isBackupRunning && backupProgress !== null ? ` Progress: ${backupProgress}%` : ''}
        </p>
      </div>

      <Tabs defaultValue="auto-queue">
        <TabsList>
          <TabsTrigger value="auto-queue">Auto backup queue ({autoBackupJobs.length})</TabsTrigger>
          <TabsTrigger value="history">Backup history ({state.backups.length})</TabsTrigger>
          <TabsTrigger value="schedules">Schedules ({state.schedules.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="auto-queue" className="space-y-4">
          <div className="glass-panel rounded-2xl px-5 py-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#CEDCF4]/70 text-[#1A53DD]">
                  <CloudUpload className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[13.5px] font-medium text-foreground">
                    {driveStatus?.connected
                      ? `Google Drive connected · ${driveStatus.accountLabel ?? 'Account'}`
                      : 'Google Drive disconnected'}
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    Target folder: {driveStatus?.folderName ?? 'CloudVault 360 Backups'} · Last
                    verified backup:{' '}
                    {autoBackupSummary.lastBackupAt
                      ? formatRelativeTime(autoBackupSummary.lastBackupAt)
                      : 'Never'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border bg-white/70 px-3 py-1 text-[11.5px] font-medium text-foreground">
                  {awsStatus?.configured
                    ? `AWS S3: ${awsStatus.region}`
                    : 'AWS S3: Not configured'}
                </span>
                {autoBackupSummary.dynamoUnsyncedCount > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={reconcilingDynamo}
                    onClick={() => void handleReconcileDynamo()}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${reconcilingDynamo ? 'animate-spin' : ''}`} />
                    Sync DynamoDB ({autoBackupSummary.dynamoUnsyncedCount})
                  </Button>
                )}
                {driveStatus?.connected ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={reconciling}
                    onClick={() => void handleReconcile()}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${reconciling ? 'animate-spin' : ''}`} />
                    {reconciling ? 'Checking Drive...' : 'Verify with Drive'}
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/app/services">Connect Drive</Link>
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 border-t border-border/70 pt-3.5 text-[12.5px]">
              <div>
                <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  Total uploaded
                </p>
                <p className="font-display text-[18px] font-semibold text-foreground tabular-nums">
                  {autoBackupSummary.totalUploadedFiles}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  Completed
                </p>
                <p className="font-display text-[18px] font-semibold text-success tabular-nums">
                  {autoBackupSummary.completedCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  Pending
                </p>
                <p className="font-display text-[18px] font-semibold text-[#1A53DD] tabular-nums">
                  {autoBackupSummary.pendingCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  Failed
                </p>
                <p className="font-display text-[18px] font-semibold text-danger tabular-nums">
                  {autoBackupSummary.failedCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  Backed-up size
                </p>
                <p className="font-display text-[18px] font-semibold text-foreground tabular-nums">
                  {formatBytes(autoBackupSummary.totalBackedUpBytes)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  Last backup
                </p>
                <p className="mt-0.5 font-medium text-foreground">
                  {autoBackupSummary.lastBackupAt
                    ? formatRelativeTime(autoBackupSummary.lastBackupAt)
                    : 'Never'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface overflow-x-auto">
            {autoBackupJobs.length === 0 ? (
              <div className="p-12 text-center">
                <p className="font-display text-[17px] font-semibold text-foreground">
                  No Google Drive backup records yet
                </p>
                <p className="mt-1.5 text-[13.5px] text-muted-foreground max-w-md mx-auto">
                  Newly uploaded files are automatically queued for Google Drive. Existing files
                  uploaded before Drive was connected are not assumed backed up—use{' '}
                  <strong className="text-foreground">Verify with Drive</strong> to match any files
                  already present in “CloudVault 360 Backups”.
                </p>
              </div>
            ) : (
              <table className="w-full min-w-[780px] text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle text-[12px] font-medium text-muted-foreground">
                    <th className="py-3 pl-5 pr-3">Filename</th>
                    <th className="py-3 px-3">Destination</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Backup Size</th>
                    <th className="py-3 px-3">Last Backup</th>
                    <th className="py-3 pl-3 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {autoBackupJobs.map((job) => (
                    <tr key={job.id} className="hover:bg-surface-subtle/80 transition-colors">
                      <td className="py-3.5 pl-5 pr-3">
                        <p className="font-medium text-foreground">
                          {job.fileName ?? job.originalFilename ?? job.fileId}
                        </p>
                        {job.errorMessage && (
                          <p className="mt-0.5 max-w-[320px] text-[11.5px] text-danger">
                            {job.errorMessage}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-muted-foreground">
                        <p className="text-foreground">Google Drive</p>
                        <p className="text-[11.5px]">{job.backupLocation}</p>
                      </td>
                      <td className="py-3.5 px-3">
                        <AutoBackupStatusBadge status={job.status} />
                      </td>
                      <td className="py-3.5 px-3 text-muted-foreground tabular-nums">
                        {job.status === 'completed' && job.backupSizeBytes !== null
                          ? formatBytes(job.backupSizeBytes)
                          : job.fileSizeBytes !== undefined
                            ? formatBytes(job.fileSizeBytes)
                            : '—'}
                      </td>
                      <td className="py-3.5 px-3 text-muted-foreground">
                        {job.status === 'completed' && job.lastBackupAt
                          ? formatRelativeTime(job.lastBackupAt)
                          : '—'}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right">
                        {job.status === 'failed' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              void retryAutoJob(job.id).catch((err) =>
                                toast.error(
                                  err instanceof Error ? err.message : 'Unable to retry backup',
                                ),
                              )
                            }
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Retry
                          </Button>
                        ) : job.cloudFileId ? (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            ID: {job.cloudFileId.slice(0, 10)}…
                          </span>
                        ) : (
                          <span className="text-[12px] text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </TabsContent>

        <TabsContent value="history">
          <div className="rounded-2xl border border-border bg-surface overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-[12px] font-medium text-muted-foreground">
                  <th className="py-3 pl-5 pr-3">Snapshot</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Files / Size</th>
                  <th className="py-3 px-3">Timestamp</th>
                  <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/80">
                {state.backups.map((job) => (
                  <tr key={job.id} className="hover:bg-surface-subtle/80 transition-colors">
                    <td className="py-3.5 pl-5 pr-3">
                      <p className="font-medium text-foreground">{job.name}</p>
                      <p className="font-mono text-[11.5px] text-muted-foreground">
                        {job.snapshotCode}
                        {job.integrityVerified && (
                          <span className="ml-2 inline-flex items-center gap-1 font-sans text-success">
                            <CheckCircle2 className="h-3 w-3" />
                            Verified
                          </span>
                        )}
                      </p>
                      {job.status === 'in_progress' && (
                        <div className="mt-2 w-44">
                          <div className="h-1.5 w-full rounded-full bg-[#B9CCEF]/60 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#1A53DD] to-[#1748D1] transition-all duration-300"
                              style={{ width: `${job.progress ?? 20}%` }}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Simulated verification · {job.progress ?? 20}%
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 capitalize text-muted-foreground">{job.type}</td>
                    <td className="py-3.5 px-3">
                      <BackupRunBadge status={job.status} />
                    </td>
                    <td className="py-3.5 px-3 text-muted-foreground tabular-nums">
                      {job.fileCount} files ·{' '}
                      {job.sizeBytes > 0 ? formatBytes(job.sizeBytes) : 'Queued'}
                    </td>
                    <td className="py-3.5 px-3 text-muted-foreground">
                      {job.status === 'scheduled'
                        ? formatDateTime(job.startedAt)
                        : formatRelativeTime(job.startedAt)}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {job.status === 'failed' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void triggerManualBackup(`Retry: ${job.name}`)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Retry
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedJob(job)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="schedules">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {state.schedules.map((sch) => (
              <div
                key={sch.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-sage/65 text-primary">
                      <CalendarClock className="h-4 w-4" />
                    </span>
                    <Switch
                      checked={sch.enabled}
                      onCheckedChange={() => toggleSchedule(sch.id)}
                      aria-label={`Toggle ${sch.label}`}
                    />
                  </div>
                  <h3 className="mt-4 font-display text-[16px] font-semibold text-foreground">
                    {sch.label}
                  </h3>
                  <p className="mt-1 text-[13px] text-muted-foreground capitalize">
                    {sch.frequency} at {sch.timeOfDay} · {sch.retentionDays}-day retention
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {sch.includePaths.map((p) => (
                      <span
                        key={p}
                        className="rounded-md bg-surface-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-border/80 flex items-center justify-between text-[12px] text-muted-foreground">
                  <span>
                    {sch.enabled
                      ? `Next run: ${formatDateTime(sch.nextRunAt)}`
                      : 'Schedule paused'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void deleteSchedule(sch.id)}
                    className="text-danger hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Backup Details Dialog */}
      <Dialog open={Boolean(selectedJob)} onOpenChange={(o) => !o && setSelectedJob(null)}>
        <DialogContent className="max-w-lg">
          {selectedJob && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedJob.name}</DialogTitle>
                <DialogDescription className="font-mono text-[12px]">
                  {selectedJob.snapshotCode} · {selectedJob.targetRegion}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-[13.5px]">
                <div className="flex items-center justify-between border-y border-border py-3">
                  <BackupRunBadge status={selectedJob.status} />
                  <span className="font-mono text-[12px] text-muted-foreground">
                    SHA · {selectedJob.checksum}
                  </span>
                </div>

                {selectedJob.errorMessage && (
                  <div className="rounded-xl border border-danger/25 bg-danger-soft p-3.5 text-[13px] text-danger">
                    {selectedJob.errorMessage}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-surface-subtle p-3 border border-border/80">
                    <p className="text-[11.5px] text-muted-foreground">Items processed</p>
                    <p className="mt-1 font-medium text-foreground">{selectedJob.fileCount} files</p>
                  </div>
                  <div className="rounded-lg bg-surface-subtle p-3 border border-border/80">
                    <p className="text-[11.5px] text-muted-foreground">Duration</p>
                    <p className="mt-1 font-medium text-foreground">
                      {selectedJob.durationSec > 0 ? `${selectedJob.durationSec}s` : 'Pending'}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-[12px] font-medium text-muted-foreground mb-1.5">
                    Included paths
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedJob.includedPaths.map((p) => (
                      <span
                        key={p}
                        className="rounded-md border border-border bg-surface-subtle px-2.5 py-1 font-mono text-[11.5px] text-foreground"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Stored in PostgreSQL with Local Storage Adapter backup copies.
                </div>
              </div>

              <DialogFooter>
                {selectedJob.status === 'failed' && (
                  <Button
                    onClick={() => {
                      void triggerManualBackup(`Retry: ${selectedJob.name}`)
                      setSelectedJob(null)
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry backup
                  </Button>
                )}
                {selectedJob.status === 'completed' && (
                  <Button variant="secondary" asChild>
                    <Link to="/app/recovery" onClick={() => setSelectedJob(null)}>
                      Inspect in Recovery Center
                    </Link>
                  </Button>
                )}
                <Button variant="outline" onClick={() => setSelectedJob(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* New Schedule Dialog */}
      <Dialog open={newScheduleOpen} onOpenChange={setNewScheduleOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create backup schedule</DialogTitle>
            <DialogDescription>
              Define a recurring checkpoint cadence for your workspace folders.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddSchedule} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sch-label">Schedule label</Label>
              <Input
                id="sch-label"
                placeholder="e.g. Evening Project Mirror"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sch-freq">Frequency</Label>
                <select
                  id="sch-freq"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as BackupSchedule['frequency'])}
                  className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="hourly">Hourly</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sch-time">Time of day</Label>
                <Input
                  id="sch-time"
                  type="time"
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sch-ret">Retention window (days)</Label>
              <Input
                id="sch-ret"
                type="number"
                min={7}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value) || 30)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewScheduleOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!label.trim()}>
                Create schedule
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
