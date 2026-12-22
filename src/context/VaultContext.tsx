import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { buildApiUrl, getAuthToken } from '@/services/api'
import { analyticsService, type AnalyticsSummary } from '@/services/analytics.service'
import { awsService } from '@/services/aws.service'
import { backupService } from '@/services/backup.service'
import { fileService } from '@/services/file.service'
import { notificationService, settingsService } from '@/services/notification.service'
import { recoveryService, type RestoreRequest } from '@/services/recovery.service'
import type {
  AutoBackupJob,
  AutoBackupSummary,
  AwsStatus,
  BackupSchedule,
  GoogleDriveStatus,
  NotificationPreferences,
  StoragePreferences,
  VaultNotification,
  VaultState,
} from '@/types'

const EMPTY_STATE: VaultState = {
  items: [],
  backups: [],
  schedules: [],
  snapshots: [],
  recoveryHistory: [],
  services: [],
  notifications: [],
  notificationPrefs: {
    backupCompleted: true,
    backupFailed: true,
    weeklyDigest: true,
    storageThreshold: true,
    securityAlerts: true,
  },
  storagePrefs: {
    compressionEnabled: true,
    deduplicationEnabled: true,
    encryptionAtRest: 'AES-256-GCM (planned for S3)',
    retentionDays: 90,
    versionLimit: 30,
    autoTrashPurgeDays: 30,
  },
}

const EMPTY_AUTO_SUMMARY: AutoBackupSummary = {
  totalUploadedFiles: 0,
  s3FilesCount: 0,
  s3UsedBytes: 0,
  dynamoUnsyncedCount: 0,
  completedCount: 0,
  pendingCount: 0,
  failedCount: 0,
  lastBackupAt: null,
  s3LastBackupAt: null,
  driveLastBackupAt: null,
  totalBackedUpBytes: 0,
  awsConfigured: false,
}

interface VaultContextValue {
  state: VaultState
  analytics: AnalyticsSummary | null
  autoBackupJobs: AutoBackupJob[]
  autoBackupSummary: AutoBackupSummary
  driveStatus: GoogleDriveStatus | null
  awsStatus: AwsStatus | null
  loading: boolean
  apiError: string | null
  unreadCount: number
  isBackupRunning: boolean
  backupProgress: number | null
  refreshAll: () => Promise<void>
  // File ops
  createFolder: (name: string, parentId: string | null) => Promise<void>
  uploadFiles: (files: File[], parentId: string | null) => Promise<void>
  renameItem: (id: string, newName: string) => Promise<void>
  toggleStar: (id: string) => Promise<void>
  downloadItem: (id: string, fileName: string) => Promise<void>
  moveToTrash: (id: string) => Promise<void>
  restoreFromTrash: (id: string) => Promise<void>
  permanentlyDelete: (id: string) => Promise<void>
  emptyTrash: () => Promise<void>
  // Backup ops
  triggerManualBackup: (name?: string) => Promise<void>
  retryAutoJob: (jobId: string) => Promise<void>
  reconcileDriveBackups: () => Promise<void>
  toggleSchedule: (scheduleId: string) => Promise<void>
  addSchedule: (schedule: Omit<BackupSchedule, 'id' | 'lastRunAt' | 'nextRunAt'>) => Promise<void>
  deleteSchedule: (scheduleId: string) => Promise<void>
  // Recovery ops
  restoreFromSnapshot: (request: RestoreRequest) => Promise<void>
  // Services ops
  toggleServiceAutoBackup: (serviceId: string) => Promise<void>
  connectGoogleDrive: () => Promise<void>
  disconnectGoogleDrive: () => Promise<void>
  // Notification ops
  markNotificationRead: (id: string) => Promise<void>
  markAllNotificationsRead: () => Promise<void>
  clearReadNotifications: () => Promise<void>
  // Settings ops
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => Promise<void>
  updateStoragePrefs: (patch: Partial<StoragePreferences>) => Promise<void>
}

const VaultContext = createContext<VaultContextValue | null>(null)

export function VaultProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth()
  const [state, setState] = useState<VaultState>(EMPTY_STATE)
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null)
  const [autoBackupJobs, setAutoBackupJobs] = useState<AutoBackupJob[]>([])
  const [autoBackupSummary, setAutoBackupSummary] = useState<AutoBackupSummary>(EMPTY_AUTO_SUMMARY)
  const [driveStatus, setDriveStatus] = useState<GoogleDriveStatus | null>(null)
  const [awsStatus, setAwsStatus] = useState<AwsStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [isBackupRunning, setIsBackupRunning] = useState(false)
  const [backupProgress, setBackupProgress] = useState<number | null>(null)

  const refreshAll = useCallback(async () => {
    if (!isAuthenticated) {
      setState(EMPTY_STATE)
      setAnalytics(null)
      setAutoBackupJobs([])
      setAutoBackupSummary(EMPTY_AUTO_SUMMARY)
      setDriveStatus(null)
      setAwsStatus(null)
      return
    }
    setLoading(true)
    setApiError(null)
    try {
      const [
        items,
        backups,
        schedules,
        snapshots,
        recoveryHistory,
        services,
        notifications,
        settings,
        summary,
        autoJobsRes,
        driveRes,
        awsRes,
      ] = await Promise.all([
        fileService.listAll(),
        backupService.listBackups(),
        backupService.listSchedules(),
        recoveryService.listSnapshots(),
        recoveryService.listHistory(),
        settingsService.listServices(),
        notificationService.list(),
        settingsService.getSettings(),
        analyticsService.getSummary(),
        backupService.listAutoJobs(),
        settingsService.getGoogleDriveStatus(),
        awsService.getStatus(false),
      ])

      setState({
        items,
        backups,
        schedules,
        snapshots,
        recoveryHistory,
        services,
        notifications,
        notificationPrefs: {
          backupCompleted: settings.backupCompleted,
          backupFailed: settings.backupFailed,
          weeklyDigest: settings.weeklyDigest,
          storageThreshold: settings.storageThreshold,
          securityAlerts: settings.securityAlerts,
        },
        storagePrefs: {
          compressionEnabled: settings.compressionEnabled,
          deduplicationEnabled: settings.deduplicationEnabled,
          encryptionAtRest: settings.encryptionAtRest,
          retentionDays: settings.retentionDays,
          versionLimit: settings.versionLimit,
          autoTrashPurgeDays: settings.autoTrashPurgeDays,
        },
      })
      setAnalytics(summary)
      setAutoBackupJobs(autoJobsRes.jobs)
      setAutoBackupSummary(autoJobsRes.summary)
      setDriveStatus(driveRes)
      setAwsStatus(awsRes)
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load workspace data from API.')
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) {
      setState(EMPTY_STATE)
      setAnalytics(null)
      return
    }
    void refreshAll()
  }, [isAuthenticated, user?.id, refreshAll])

  // Real-time authenticated Server-Sent Events subscription
  useEffect(() => {
    if (!isAuthenticated) return
    const token = getAuthToken()
    if (!token) return

    const url = buildApiUrl(`/events/stream?token=${encodeURIComponent(token)}`)
    const source = new EventSource(url)

    source.addEventListener('backup_progress', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as { progress?: number }
        setIsBackupRunning(true)
        if (typeof data.progress === 'number') setBackupProgress(data.progress)
      } catch {
        // ignore parse issues
      }
    })

    source.addEventListener('backup_completed', () => {
      setIsBackupRunning(false)
      setBackupProgress(null)
      void refreshAll()
    })

    source.addEventListener('backup_failed', () => {
      setIsBackupRunning(false)
      setBackupProgress(null)
      void refreshAll()
    })

    source.addEventListener('file_updated', () => {
      void fileService.listAll().then((items) => {
        setState((prev) => ({ ...prev, items }))
      })
      void analyticsService.getSummary().then(setAnalytics)
    })

    source.addEventListener('auto_backup_updated', () => {
      void backupService.listAutoJobs().then((res) => {
        setAutoBackupJobs(res.jobs)
        setAutoBackupSummary(res.summary)
      })
      void fileService.listAll().then((items) => {
        setState((prev) => ({ ...prev, items }))
      })
      void settingsService.getGoogleDriveStatus().then(setDriveStatus)
    })

    source.addEventListener('aws_backup_updated', () => {
      void awsService.getStatus(false).then(setAwsStatus)
      void fileService.listAll().then((items) => {
        setState((prev) => ({ ...prev, items }))
      })
    })

    source.addEventListener('recovery_completed', () => {
      void refreshAll()
    })

    source.addEventListener('notification_created', (evt) => {
      try {
        const notif = JSON.parse((evt as MessageEvent).data) as VaultNotification
        setState((prev) => ({
          ...prev,
          notifications: [notif, ...prev.notifications.filter((n) => n.id !== notif.id)].slice(0, 60),
        }))
      } catch {
        // ignore
      }
    })

    let statsTimer: number | null = null
    source.addEventListener('stats_updated', () => {
      if (statsTimer !== null) return
      statsTimer = window.setTimeout(() => {
        statsTimer = null
        void analyticsService.getSummary().then(setAnalytics)
      }, 400)
    })

    return () => {
      if (statsTimer !== null) window.clearTimeout(statsTimer)
      source.close()
    }
  }, [isAuthenticated, user?.id, refreshAll])

  // Safe fallback polling ONLY while an auto-backup job is actively pending/processing/retrying
  useEffect(() => {
    if (!isAuthenticated) return
    const hasActiveJobs = autoBackupJobs.some(
      (j) => j.status === 'pending' || j.status === 'processing' || j.status === 'retrying',
    )
    if (!hasActiveJobs) return

    const id = window.setInterval(() => {
      void backupService.listAutoJobs().then((res) => {
        setAutoBackupJobs(res.jobs)
        setAutoBackupSummary(res.summary)
      })
      void fileService.listAll().then((items) => {
        setState((prev) => ({ ...prev, items }))
      })
    }, 6000)

    return () => window.clearInterval(id)
  }, [isAuthenticated, autoBackupJobs])

  const unreadCount = state.notifications.filter((n) => !n.read).length

  const createFolder = useCallback(async (name: string, parentId: string | null) => {
    const folder = await fileService.createFolder(name.trim(), parentId)
    setState((prev) => ({ ...prev, items: [folder, ...prev.items] }))
    toast.success(`Folder “${folder.name}” created`)
  }, [])

  const uploadFiles = useCallback(async (files: File[], parentId: string | null) => {
    if (files.length === 0) return
    const uploaded = await fileService.uploadFiles(files, parentId)
    setState((prev) => ({ ...prev, items: [...uploaded, ...prev.items] }))
    void backupService.listAutoJobs().then((res) => {
      setAutoBackupJobs(res.jobs)
      setAutoBackupSummary(res.summary)
    })
    const label = uploaded.length === 1 ? `“${uploaded[0].name}”` : `${uploaded.length} files`
    toast.success(`${label} uploaded and queued for automatic backup`)
  }, [])

  const renameItem = useCallback(async (id: string, newName: string) => {
    const updated = await fileService.updateItem(id, { name: newName.trim() })
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? updated : item)),
    }))
    toast.success(`Renamed to “${updated.name}”`)
  }, [])

  const toggleStar = useCallback(async (id: string) => {
    const target = state.items.find((i) => i.id === id)
    if (!target) return
    const updated = await fileService.updateItem(id, { isStarred: !target.isStarred })
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? updated : item)),
    }))
  }, [state.items])

  const downloadItem = useCallback(async (id: string, fileName: string) => {
    await fileService.downloadFile(id, fileName)
    toast.success(`Downloaded “${fileName}”`)
  }, [])

  const moveToTrash = useCallback(async (id: string) => {
    await fileService.moveToTrash(id)
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) =>
        i.id === id ? { ...i, isDeleted: true, deletedAt: new Date().toISOString() } : i,
      ),
    }))
    toast.info('Moved to Trash')
  }, [])

  const restoreFromTrash = useCallback(async (id: string) => {
    const updated = await fileService.restoreFromTrash(id)
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === id ? updated : i)),
    }))
    toast.success(`Restored “${updated.name}” from Trash`)
  }, [])

  const permanentlyDelete = useCallback(async (id: string) => {
    await fileService.permanentlyDelete(id)
    setState((prev) => ({ ...prev, items: prev.items.filter((i) => i.id !== id) }))
    toast.success('Item permanently deleted from disk and database')
  }, [])

  const emptyTrash = useCallback(async () => {
    await fileService.emptyTrash()
    setState((prev) => ({ ...prev, items: prev.items.filter((i) => !i.isDeleted) }))
    toast.success('Trash emptied')
  }, [])

  const triggerManualBackup = useCallback(async (name?: string) => {
    setIsBackupRunning(true)
    setBackupProgress(10)
    try {
      const backup = await backupService.createBackup(name)
      toast.success(`Backup ${backup.snapshotCode} completed`, {
        description: `Created real versioned copies for ${backup.fileCount} file(s).`,
      })
      await refreshAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Backup failed')
    } finally {
      setIsBackupRunning(false)
      setBackupProgress(null)
    }
  }, [refreshAll])

  const toggleSchedule = useCallback(async (scheduleId: string) => {
    const target = state.schedules.find((s) => s.id === scheduleId)
    if (!target) return
    const updated = await backupService.updateSchedule(scheduleId, { enabled: !target.enabled })
    setState((prev) => ({
      ...prev,
      schedules: prev.schedules.map((s) => (s.id === scheduleId ? updated : s)),
    }))
    toast.success('Backup schedule updated')
  }, [state.schedules])

  const addSchedule = useCallback(
    async (schedule: Omit<BackupSchedule, 'id' | 'lastRunAt' | 'nextRunAt'>) => {
      const created = await backupService.createSchedule(schedule)
      setState((prev) => ({ ...prev, schedules: [created, ...prev.schedules] }))
      toast.success(`Schedule “${created.label}” created`)
    },
    [],
  )

  const deleteSchedule = useCallback(async (scheduleId: string) => {
    await backupService.deleteSchedule(scheduleId)
    setState((prev) => ({
      ...prev,
      schedules: prev.schedules.filter((s) => s.id !== scheduleId),
    }))
    toast.success('Schedule deleted')
  }, [])

  const restoreFromSnapshot = useCallback(
    async (request: RestoreRequest) => {
      const record = await recoveryService.restore(request)
      toast.success(`Restored “${record.targetName}”`, {
        description: `Actual file bytes recovered from ${record.snapshotCode}.`,
      })
      await refreshAll()
    },
    [refreshAll],
  )

  const retryAutoJob = useCallback(async (jobId: string) => {
    const updated = await backupService.retryAutoJob(jobId)
    setAutoBackupJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)))
    toast.success('Backup job re-queued for Google Drive')
    void backupService.listAutoJobs().then((res) => {
      setAutoBackupJobs(res.jobs)
      setAutoBackupSummary(res.summary)
    })
  }, [])

  const reconcileDriveBackups = useCallback(async () => {
    const result = await backupService.reconcileDriveBackups()
    toast.success(
      result.matchedCount > 0
        ? `Verified ${result.matchedCount} file(s) in Google Drive`
        : 'Google Drive checked — no unmatched backups found',
      {
        description: `${result.driveFilesFound} file(s) found in CloudVault 360 Backups.`,
      },
    )
    await refreshAll()
  }, [refreshAll])

  const connectGoogleDrive = useCallback(async () => {
    const url = await settingsService.getGoogleDriveAuthUrl()
    window.location.href = url
  }, [])

  const disconnectGoogleDrive = useCallback(async () => {
    await settingsService.disconnectGoogleDrive()
    toast.info('Google Drive disconnected')
    await refreshAll()
  }, [refreshAll])

  const toggleServiceAutoBackup = useCallback(
    async (serviceId: string) => {
      const target = state.services.find((s) => s.id === serviceId)
      if (!target) return
      const updated = await settingsService.updateService(serviceId, {
        autoBackupEnabled: !target.autoBackupEnabled,
      })
      setState((prev) => ({
        ...prev,
        services: prev.services.map((s) => (s.id === serviceId ? updated : s)),
      }))
      if (serviceId === 'google_drive') {
        void settingsService.getGoogleDriveStatus().then(setDriveStatus)
      }
    },
    [state.services],
  )

  const markNotificationRead = useCallback(async (id: string) => {
    await notificationService.markRead(id)
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }))
  }, [])

  const markAllNotificationsRead = useCallback(async () => {
    await notificationService.markAllRead()
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }))
    toast.success('All notifications marked as read')
  }, [])

  const clearReadNotifications = useCallback(async () => {
    await notificationService.clearRead()
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => !n.read),
    }))
    toast.info('Cleared read notifications')
  }, [])

  const updateNotificationPrefs = useCallback(async (patch: Partial<NotificationPreferences>) => {
    const updated = await settingsService.updateSettings(patch)
    setState((prev) => ({
      ...prev,
      notificationPrefs: {
        backupCompleted: updated.backupCompleted,
        backupFailed: updated.backupFailed,
        weeklyDigest: updated.weeklyDigest,
        storageThreshold: updated.storageThreshold,
        securityAlerts: updated.securityAlerts,
      },
    }))
    toast.success('Notification preferences saved to PostgreSQL')
  }, [])

  const updateStoragePrefs = useCallback(async (patch: Partial<StoragePreferences>) => {
    const updated = await settingsService.updateSettings(patch)
    setState((prev) => ({
      ...prev,
      storagePrefs: {
        compressionEnabled: updated.compressionEnabled,
        deduplicationEnabled: updated.deduplicationEnabled,
        encryptionAtRest: updated.encryptionAtRest,
        retentionDays: updated.retentionDays,
        versionLimit: updated.versionLimit,
        autoTrashPurgeDays: updated.autoTrashPurgeDays,
      },
    }))
    toast.success('Storage preferences saved to PostgreSQL')
  }, [])

  return (
    <VaultContext.Provider
      value={{
        state,
        analytics,
        autoBackupJobs,
        autoBackupSummary,
        driveStatus,
        awsStatus,
        loading,
        apiError,
        unreadCount,
        isBackupRunning,
        backupProgress,
        refreshAll,
        createFolder,
        uploadFiles,
        renameItem,
        toggleStar,
        downloadItem,
        moveToTrash,
        restoreFromTrash,
        permanentlyDelete,
        emptyTrash,
        triggerManualBackup,
        retryAutoJob,
        reconcileDriveBackups,
        toggleSchedule,
        addSchedule,
        deleteSchedule,
        restoreFromSnapshot,
        toggleServiceAutoBackup,
        connectGoogleDrive,
        disconnectGoogleDrive,
        markNotificationRead,
        markAllNotificationsRead,
        clearReadNotifications,
        updateNotificationPrefs,
        updateStoragePrefs,
      }}
    >
      {children}
    </VaultContext.Provider>
  )
}

export function useVault() {
  const ctx = useContext(VaultContext)
  if (!ctx) throw new Error('useVault must be used inside VaultProvider')
  return ctx
}
