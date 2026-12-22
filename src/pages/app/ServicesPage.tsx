import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { CheckCircle2, CloudUpload, Info, Link2Off, Loader2, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useVault } from '@/context/VaultContext'
import { formatRelativeTime } from '@/lib/utils'

function ServiceMark({ id }: { id: string }) {
  if (id === 'google_drive') {
    return (
      <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden="true">
        <path fill="#1A53DD" d="M12.5 5h7l9 15.5h-7L12.5 5Z" />
        <path fill="#1748D1" d="M3.5 20.5 12.5 5l3.5 6-9 15.5-3.5-6Z" />
        <path fill="#B9CCEF" d="M10.5 20.5H28.5l-3.5 6H7l3.5-6Z" />
      </svg>
    )
  }
  if (id === 'onedrive') {
    return (
      <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden="true">
        <path fill="#1A53DD" d="M21 13.5a5.5 5.5 0 0 0-10.2-1.8A4.8 4.8 0 0 0 5 16.4 4.6 4.6 0 0 0 9.6 21h11.9a4 4 0 0 0-.5-7.5Z" />
        <path fill="#B9CCEF" opacity="0.8" d="M13 15.5a5 5 0 0 1 8.9 1.3A3.5 3.5 0 0 1 22 23.5H11.5a4.5 4.5 0 0 1 1.5-8Z" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 text-foreground" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.19-3.37-1.19-.45-1.15-1.11-1.46-1.11-1.46-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03a9.5 9.5 0 0 1 5 0c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.94.36.31.68.92.68 1.85v2.74c0 .26.18.58.69.48A10 10 0 0 0 12 2Z" />
    </svg>
  )
}

export function ServicesPage() {
  const {
    state,
    driveStatus,
    toggleServiceAutoBackup,
    connectGoogleDrive,
    disconnectGoogleDrive,
    refreshAll,
  } = useVault()
  const [searchParams, setSearchParams] = useSearchParams()
  const [busyDrive, setBusyDrive] = useState(false)

  useEffect(() => {
    const driveParam = searchParams.get('drive')
    if (!driveParam) return
    if (driveParam === 'connected') {
      toast.success('Google Drive connected. Automatic backup is now enabled.')
      void refreshAll()
    } else if (driveParam === 'error') {
      const reason = searchParams.get('reason') ?? 'Authorization was cancelled or failed.'
      toast.error(`Google Drive connection failed: ${reason}`)
    }
    setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams, refreshAll])

  const handleConnectDrive = async () => {
    setBusyDrive(true)
    try {
      await connectGoogleDrive()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start Google Drive OAuth flow')
      setBusyDrive(false)
    }
  }

  const handleDisconnectDrive = async () => {
    setBusyDrive(true)
    try {
      await disconnectGoogleDrive()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to disconnect Google Drive')
    } finally {
      setBusyDrive(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
          Integrations · Connectors
        </p>
        <h1 className="mt-1.5 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight text-foreground">
          Connected Services
        </h1>
        <p className="mt-1.5 text-[14px] text-muted-foreground">
          Connect your personal Google Drive for automatic background backups whenever you upload a
          file.
        </p>
      </div>

      {driveStatus && !driveStatus.configured && (
        <div className="flex items-start gap-2.5 border-l-2 border-[#1A53DD] pl-4 py-1 text-[13px] text-muted-foreground">
          <Info className="h-4 w-4 mt-0.5 shrink-0 text-[#1A53DD]" />
          <p>
            Google Drive OAuth credentials (<code className="font-mono text-[12px]">GOOGLE_CLIENT_ID</code>{' '}
            and <code className="font-mono text-[12px]">GOOGLE_CLIENT_SECRET</code>) are not yet
            set in <code className="font-mono text-[12px]">server/.env</code>. Once configured,
            connecting Google Drive will automatically back up every uploaded file to{' '}
            <strong className="text-foreground">CloudVault 360 Backups</strong>.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {state.services.map((svc) => {
          const isDrive = svc.id === 'google_drive'
          const isConnected = isDrive ? Boolean(driveStatus?.connected) : svc.status === 'connected'

          return (
            <div key={svc.id} className="glass-panel flex flex-col justify-between rounded-3xl p-6">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/80 bg-white/70">
                    <ServiceMark id={svc.id} />
                  </span>
                  {isConnected ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      Connected
                    </Badge>
                  ) : isDrive && driveStatus?.status === 'disconnected' ? (
                    <Badge variant="warning">Disconnected</Badge>
                  ) : (
                    <Badge variant="neutral">Not connected</Badge>
                  )}
                </div>

                <h2 className="mt-4 font-display text-[18px] font-semibold text-foreground">
                  {svc.name}
                </h2>
                <p className="text-[12px] text-muted-foreground">
                  {isConnected && (driveStatus?.accountLabel || svc.accountLabel)
                    ? driveStatus?.accountLabel || svc.accountLabel
                    : svc.provider}
                </p>
                <p className="mt-3 text-[13.5px] leading-relaxed text-muted-foreground">
                  {svc.description}
                </p>

                {isDrive && isConnected && (
                  <div className="mt-4 rounded-2xl border border-white/75 bg-white/55 px-3.5 py-2.5 text-[12px] space-y-1">
                    <p className="text-muted-foreground">
                      Backup folder:{' '}
                      <span className="font-medium text-foreground">
                        {driveStatus?.folderName ?? 'CloudVault 360 Backups'}
                      </span>
                    </p>
                    <p className="text-muted-foreground">
                      Last backup:{' '}
                      <span className="font-medium text-foreground">
                        {driveStatus?.summary.lastBackupAt
                          ? formatRelativeTime(driveStatus.summary.lastBackupAt)
                          : 'Waiting for first upload'}
                      </span>
                    </p>
                  </div>
                )}

                <div className="mt-4 space-y-1.5 border-t border-border/80 pt-3.5 text-[12px] text-muted-foreground">
                  <p className="font-medium text-foreground">
                    {isDrive ? 'OAuth scopes' : 'Planned scopes'}
                  </p>
                  {svc.scopes.map((scope) => (
                    <p key={scope} className="flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#1A53DD] shrink-0" />
                      {scope}
                    </p>
                  ))}
                </div>
              </div>

              <div className="mt-6 space-y-3 border-t border-border/80 pt-4 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Automatic backup</span>
                  <Switch
                    checked={svc.autoBackupEnabled}
                    disabled={isDrive && !isConnected}
                    onCheckedChange={() => void toggleServiceAutoBackup(svc.id)}
                    aria-label={`Toggle auto-backup for ${svc.name}`}
                  />
                </div>

                {isDrive && (
                  <div className="pt-1">
                    {isConnected ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={busyDrive}
                        onClick={() => void handleDisconnectDrive()}
                      >
                        {busyDrive ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Link2Off className="h-3.5 w-3.5" />
                        )}
                        Disconnect Google Drive
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="w-full"
                        disabled={busyDrive}
                        onClick={() => void handleConnectDrive()}
                      >
                        {busyDrive ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CloudUpload className="h-3.5 w-3.5" />
                        )}
                        Connect Google Drive
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
