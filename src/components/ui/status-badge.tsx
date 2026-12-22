import { CheckCircle2, Clock, Loader2, ShieldAlert, CalendarClock, RefreshCw } from 'lucide-react'
import { Badge } from './badge'
import type { AutoBackupJobStatus, BackupRunStatus, BackupStatus } from '@/types'

export function AutoBackupStatusBadge({ status }: { status: AutoBackupJobStatus }) {
  if (status === 'completed') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" />
        Completed
      </Badge>
    )
  }
  if (status === 'processing') {
    return (
      <Badge variant="sky">
        <Loader2 className="h-3 w-3 animate-spin" />
        Processing
      </Badge>
    )
  }
  if (status === 'retrying') {
    return (
      <Badge variant="sky">
        <RefreshCw className="h-3 w-3 animate-spin" />
        Processing
      </Badge>
    )
  }
  if (status === 'failed') {
    return (
      <Badge variant="danger">
        <ShieldAlert className="h-3 w-3" />
        Failed
      </Badge>
    )
  }
  return (
    <Badge variant="neutral">
      <Clock className="h-3 w-3" />
      Pending
    </Badge>
  )
}

/**
 * Displays the real Google Drive backup status for a file.
 * Never assumes a file is Completed without a confirmed Google Drive auto-backup record.
 */
export function FileBackupBadge({
  autoBackupStatus,
}: {
  status?: BackupStatus
  autoBackupStatus?: AutoBackupJobStatus | null
}) {
  if (autoBackupStatus) {
    return <AutoBackupStatusBadge status={autoBackupStatus} />
  }
  return (
    <Badge variant="neutral">
      <Clock className="h-3 w-3" />
      Pending
    </Badge>
  )
}

export function BackupRunBadge({ status }: { status: BackupRunStatus }) {
  if (status === 'completed') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" />
        Completed
      </Badge>
    )
  }
  if (status === 'in_progress') {
    return (
      <Badge variant="sky">
        <Loader2 className="h-3 w-3 animate-spin" />
        In Progress
      </Badge>
    )
  }
  if (status === 'failed') {
    return (
      <Badge variant="danger">
        <ShieldAlert className="h-3 w-3" />
        Failed
      </Badge>
    )
  }
  return (
    <Badge variant="neutral">
      <CalendarClock className="h-3 w-3" />
      Scheduled
    </Badge>
  )
}
