import { useState } from 'react'
import { CheckCircle2, Info, Loader2, RotateCcw, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { FileIcon } from '@/components/files/FileIcon'
import { useVault } from '@/context/VaultContext'
import { awsService } from '@/services/aws.service'
import { formatBytes, formatDateTime, formatRelativeTime } from '@/lib/utils'
import type { RecoverySnapshot, S3ObjectVersion } from '@/types'

interface PendingRestore {
  backupId: string
  snapshotCode: string
  targetName: string
  fileId?: string
  versionId?: string
  destination: string
}

export function RecoveryPage() {
  const { state, awsStatus, restoreFromSnapshot, refreshAll } = useVault()
  const [selectedId, setSelectedId] = useState<string>(state.snapshots[0]?.id ?? '')
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [versionFileId, setVersionFileId] = useState<string>('')
  const [s3Versions, setS3Versions] = useState<S3ObjectVersion[]>([])
  const [loadingVersions, setLoadingVersions] = useState(false)

  const cloudFiles = state.items.filter((i) => i.category !== 'folder')
  const selectedCloudFile = cloudFiles.find((f) => f.id === versionFileId) ?? cloudFiles[0]

  const loadS3Versions = async (fileId: string) => {
    setVersionFileId(fileId)
    setLoadingVersions(true)
    try {
      const res = await awsService.listFileVersions(fileId)
      setS3Versions(res.versions)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load S3 versions')
      setS3Versions([])
    } finally {
      setLoadingVersions(false)
    }
  }

  const handleRestoreS3Version = async (fileId: string, versionId: string) => {
    setRestoring(true)
    try {
      await awsService.restoreS3Version(fileId, versionId)
      toast.success('Restored file version from Amazon S3')
      await refreshAll()
      await loadS3Versions(fileId)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'S3 restore failed')
    } finally {
      setRestoring(false)
    }
  }

  const handleRestoreDrive = async (fileId: string) => {
    setRestoring(true)
    try {
      await awsService.restoreFromDrive(fileId)
      toast.success('Recovered file from Google Drive backup')
      await refreshAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Google Drive recovery failed')
    } finally {
      setRestoring(false)
    }
  }

  const selected: RecoverySnapshot | undefined =
    state.snapshots.find((s) => s.id === selectedId) ?? state.snapshots[0]

  const executeRestore = async () => {
    if (!pendingRestore) return
    setRestoring(true)
    try {
      await restoreFromSnapshot({
        backupId: pendingRestore.backupId,
        fileId: pendingRestore.fileId,
        versionId: pendingRestore.versionId,
        destination: pendingRestore.destination,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Restore failed')
    } finally {
      setRestoring(false)
      setPendingRestore(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl border border-white/80 shadow-[var(--shadow-soft)]">
        <img
          src="/images/vault-ice-strata.jpg"
          alt="Aligned crystalline slabs of powder-blue and periwinkle optical glass evoking immutable snapshots"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#E5EBF9]/95 via-[#E5EBF9]/76 to-[#CEDCF4]/24 dark:from-[#060C2E]/94 dark:via-[#060C2E]/82 dark:to-[#060C2E]/45"
        />
        <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
              Restoration · Point-in-Time
            </p>
            <h1 className="mt-1.5 font-display text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-tight text-foreground">
              Recovery Center
            </h1>
            <p className="mt-1.5 max-w-xl text-[14px] text-foreground/78">
              Select a verified snapshot to restore actual file bytes from stored backup versions.
            </p>
          </div>
          <span className="glass-floating inline-flex items-center gap-1.5 self-start sm:self-end rounded-full px-3.5 py-1.5 text-[12px] font-medium text-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-[#1A53DD]" />
            {state.snapshots.length} verified checkpoints
          </span>
        </div>
      </div>

      <div className="flex items-start gap-2.5 border-l-2 border-[#1A53DD] pl-4 py-1 text-[13px] text-muted-foreground">
        <Info className="h-4 w-4 mt-0.5 shrink-0 text-[#1A53DD]" />
        <p>
          Restores copy <strong className="text-foreground">real versioned backup files</strong>{' '}
          from Amazon S3 (when configured), Google Drive secondary backups, or local snapshot copies
          and log audit entries in PostgreSQL{awsStatus?.dynamoConfigured ? ' and DynamoDB' : ''}.
        </p>
      </div>

      {/* Cloud Version & Google Drive Recovery Panel */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-muted-foreground">
              Cloud Object Recovery · Amazon S3 & Google Drive
            </p>
            <h2 className="mt-0.5 font-display text-[17px] font-semibold text-foreground">
              Restore S3 versions or recover from Google Drive
            </h2>
          </div>
          <span className="rounded-full border border-border bg-white/70 px-3 py-1 text-[11.5px] font-medium text-foreground">
            {awsStatus?.s3Configured ? 'Amazon S3 Active' : 'Amazon S3 Not Configured'}
          </span>
        </div>

        {cloudFiles.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">No files available to recover yet.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedCloudFile?.id ?? ''}
                onChange={(e) => void loadS3Versions(e.target.value)}
                aria-label="Select file for cloud recovery"
                className="flex h-9 min-w-[240px] max-w-sm rounded-lg border border-border bg-surface px-3 text-[13px] text-foreground focus:border-primary focus:outline-none"
              >
                {cloudFiles.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.storageProvider === 's3' ? 'Amazon S3' : 'Local'})
                  </option>
                ))}
              </select>

              {selectedCloudFile && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={loadingVersions}
                    onClick={() => void loadS3Versions(selectedCloudFile.id)}
                  >
                    {loadingVersions && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Load S3 versions
                  </Button>
                  {selectedCloudFile.autoBackup?.status === 'completed' &&
                    selectedCloudFile.autoBackup.cloudFileId && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={restoring}
                        onClick={() => void handleRestoreDrive(selectedCloudFile.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Recover from Google Drive
                      </Button>
                    )}
                </>
              )}
            </div>

            {s3Versions.length > 0 && (
              <div className="divide-y divide-border/80 rounded-2xl border border-border bg-white/70">
                {s3Versions.map((ver) => (
                  <div
                    key={ver.versionId}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[12.5px]"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-foreground truncate">
                        {ver.versionId}
                        {ver.isLatest && (
                          <span className="ml-2 font-sans text-[11px] font-medium text-success">
                            Latest
                          </span>
                        )}
                        {ver.isDeleteMarker && (
                          <span className="ml-2 font-sans text-[11px] font-medium text-danger">
                            Delete marker
                          </span>
                        )}
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {ver.lastModified ? formatDateTime(ver.lastModified) : 'Unknown date'} ·{' '}
                        {formatBytes(ver.sizeBytes)}
                      </p>
                    </div>
                    {!ver.isDeleteMarker && selectedCloudFile && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={restoring}
                        onClick={() => void handleRestoreS3Version(selectedCloudFile.id, ver.versionId)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore version
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 glass-panel rounded-3xl p-5">
          <p className="text-[12px] font-medium uppercase tracking-[0.07em] text-muted-foreground mb-4">
            Recovery Timeline
          </p>
          {state.snapshots.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              No backup snapshots yet. Create a backup from the Backups page first.
            </p>
          ) : (
            <div className="relative space-y-2 before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-px before:bg-border">
              {state.snapshots.map((snap) => {
                const active = snap.id === selected?.id
                return (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => setSelectedId(snap.id)}
                    className={`relative flex w-full items-start gap-3.5 rounded-2xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-[#1A53DD]/35 bg-[#CEDCF4]/65 dark:bg-[#1A53DD]/20'
                        : 'border-transparent hover:bg-[#E5EBF9]/70'
                    }`}
                  >
                    <span
                      className={`relative z-10 mt-1 flex h-3 w-3 shrink-0 rounded-full ring-4 ${
                        active ? 'bg-[#1A53DD] ring-[#B9CCEF]' : 'bg-[#B9CCEF] ring-surface'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11.5px] font-medium text-foreground">
                          {snap.code}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {formatRelativeTime(snap.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[13.5px] font-medium text-foreground truncate">
                        {snap.label}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                        {snap.fileCount} items · {formatBytes(snap.totalSizeBytes)}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-6">
          {selected && (
            <div className="glass-panel rounded-3xl overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border bg-white/45 px-6 py-5">
                <div>
                  <div className="flex items-center gap-2 text-[12px] text-success font-medium">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Checksum Verified · {selected.code}
                  </div>
                  <h2 className="mt-1 font-display text-xl font-semibold text-foreground">
                    {selected.label}
                  </h2>
                  <p className="text-[12.5px] text-muted-foreground">
                    Captured {formatDateTime(selected.createdAt)} · {selected.fileCount} version(s)
                  </p>
                </div>

                <Button
                  size="sm"
                  disabled={restoring || selected.includedItems.length === 0}
                  onClick={() =>
                    setPendingRestore({
                      backupId: selected.id,
                      snapshotCode: selected.code,
                      targetName: selected.label,
                      destination: `/Restored/${selected.code}`,
                    })
                  }
                >
                  {restoring ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                  Restore snapshot
                </Button>
              </div>

              <div className="divide-y divide-border/80 bg-white/70 dark:bg-transparent">
                {selected.includedItems.map((item) => (
                  <div
                    key={`${selected.id}_${item.itemId}_${item.versionNumber}`}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-6 py-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileIcon category={item.category} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-foreground">{item.name}</p>
                        <p className="text-[12px] text-muted-foreground">
                          {formatBytes(item.sizeBytes)} · v{item.versionNumber}
                        </p>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={restoring}
                      onClick={() =>
                        setPendingRestore({
                          backupId: selected.id,
                          snapshotCode: selected.code,
                          targetName: item.name,
                          fileId: item.itemId,
                          versionId: item.versionId,
                          destination: item.path,
                        })
                      }
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore v{item.versionNumber}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="glass-panel rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-border">
              <h3 className="font-display text-[17px] font-semibold text-foreground">Recovery history</h3>
              <p className="text-[12.5px] text-muted-foreground">
                Persisted audit log stored in PostgreSQL
              </p>
            </div>
            {state.recoveryHistory.length === 0 ? (
              <p className="p-6 text-[13px] text-muted-foreground">No restores performed yet.</p>
            ) : (
              <div className="divide-y divide-border/80">
                {state.recoveryHistory.map((rec) => (
                  <div key={rec.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-[13px]">
                    <div className="flex items-center gap-3 min-w-0">
                      <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">
                          {rec.targetName}
                          {rec.versionNumber && (
                            <span className="ml-1.5 font-mono text-[11.5px] text-muted-foreground">
                              (v{rec.versionNumber})
                            </span>
                          )}
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          From <span className="font-mono">{rec.snapshotCode}</span> →{' '}
                          <span className="font-mono">{rec.destination}</span>
                        </p>
                      </div>
                    </div>
                    <div className="text-right text-[12px] text-muted-foreground">
                      <p>{formatBytes(rec.bytesRestored)}</p>
                      <p>{formatRelativeTime(rec.restoredAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onOpenChange={(o) => !o && setPendingRestore(null)}
        title={`Restore “${pendingRestore?.targetName ?? ''}”?`}
        description={`This restores the actual stored backup file bytes from snapshot ${pendingRestore?.snapshotCode ?? ''} into your live workspace.`}
        confirmLabel="Restore file"
        loading={restoring}
        onConfirm={executeRestore}
      />
    </div>
  )
}
