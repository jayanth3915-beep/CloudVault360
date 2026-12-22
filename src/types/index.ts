export type FileCategory = 'folder' | 'document' | 'spreadsheet' | 'image' | 'archive' | 'code' | 'pdf' | 'audio'

export type BackupStatus = 'backed_up' | 'syncing' | 'pending' | 'failed'

export interface FileVersion {
  id: string
  versionNumber: number
  sizeBytes: number
  createdAt: string
  note: string
  author: string
  checksum: string
  snapshotId: string
}

export type AutoBackupJobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'retrying'

export interface AutoBackupJob {
  id: string
  fileId: string
  originalFilename?: string
  fileName?: string
  fileSizeBytes?: number
  fileCategory?: FileCategory
  provider: string
  cloudFileId: string | null
  cloudFolderId: string | null
  status: AutoBackupJobStatus
  retryCount: number
  maxRetries: number
  nextRunAt: string
  lastBackupAt: string | null
  backupSizeBytes: number | null
  errorMessage: string | null
  backupLocation: string
  createdAt: string
  updatedAt: string
}

export interface AutoBackupSummary {
  totalUploadedFiles: number
  s3FilesCount: number
  s3UsedBytes: number
  dynamoUnsyncedCount: number
  completedCount: number
  pendingCount: number
  failedCount: number
  lastBackupAt: string | null
  s3LastBackupAt: string | null
  driveLastBackupAt: string | null
  totalBackedUpBytes: number
  awsConfigured: boolean
}

export interface AwsStatus {
  configured: boolean
  s3Configured: boolean
  dynamoConfigured: boolean
  region: string | null
  bucket: string | null
  table: string | null
  versioningEnabled: boolean
  sse: string
  s3Health: { reachable: boolean; versioningStatus: string; error?: string } | null
  dynamoHealth: { reachable: boolean; status: string; error?: string } | null
  summary: AutoBackupSummary
}

export interface S3ObjectVersion {
  versionId: string
  isLatest: boolean
  lastModified: string | null
  sizeBytes: number
  etag: string | null
  isDeleteMarker: boolean
}

export interface GoogleDriveStatus {
  configured: boolean
  connected: boolean
  status: 'not_configured' | 'connected' | 'disconnected' | 'error'
  accountLabel: string | null
  folderName: string
  hasFolder: boolean
  lastSyncAt: string | null
  autoBackupEnabled: boolean
  summary: AutoBackupSummary
}

export interface VaultItem {
  id: string
  name: string
  parentId: string | null
  category: FileCategory
  mimeType: string
  sizeBytes: number
  modifiedAt: string
  createdAt: string
  backupStatus: BackupStatus
  lastBackedUpAt: string | null
  checksum: string
  storageKey?: string
  storageProvider?: 's3' | 'local'
  s3Bucket?: string | null
  s3ObjectKey?: string | null
  s3VersionId?: string | null
  s3BackupStatus?: 'pending' | 'processing' | 'completed' | 'failed'
  s3BackupAt?: string | null
  s3ErrorMessage?: string | null
  dynamoSynced?: boolean
  owner: string
  isStarred?: boolean
  isDeleted?: boolean
  deletedAt?: string | null
  description?: string
  previewText?: string
  autoBackup?: AutoBackupJob | null
  versions: FileVersion[]
}

export type BackupRunStatus = 'completed' | 'in_progress' | 'failed' | 'scheduled'

export interface BackupJob {
  id: string
  name: string
  snapshotCode: string
  type: 'automated' | 'manual' | 'incremental'
  status: BackupRunStatus
  startedAt: string
  completedAt: string | null
  durationSec: number
  fileCount: number
  sizeBytes: number
  integrityVerified: boolean
  checksum: string
  targetRegion: string
  errorMessage?: string
  progress?: number
  includedPaths: string[]
  isSimulated: boolean
}

export interface BackupSchedule {
  id: string
  label: string
  frequency: 'hourly' | 'daily' | 'weekly' | 'monthly'
  timeOfDay: string
  retentionDays: number
  enabled: boolean
  includePaths: string[]
  nextRunAt: string
  lastRunAt: string | null
}

export interface RecoverySnapshot {
  id: string
  backupJobId: string
  code: string
  label: string
  createdAt: string
  fileCount: number
  totalSizeBytes: number
  integrityVerified: boolean
  includedItems: Array<{
    itemId: string
    versionId?: string
    name: string
    path: string
    category: FileCategory
    sizeBytes: number
    versionNumber: number
    checksum?: string
  }>
}

export interface RecoveryRecord {
  id: string
  snapshotCode: string
  targetName: string
  targetType: 'file' | 'folder' | 'snapshot'
  versionNumber?: number
  restoredAt: string
  status: 'completed' | 'in_progress'
  bytesRestored: number
  destination: string
  isSimulated: boolean
}

export type ServiceId = 'google_drive' | 'onedrive' | 'github'

export interface ConnectedService {
  id: ServiceId
  name: string
  provider: string
  description: string
  status: 'not_configured' | 'connected' | 'disconnected' | 'error' | 'available' | 'configured_mock'
  accountLabel: string | null
  lastSyncAt: string | null
  syncedFilesCount: number
  autoBackupEnabled: boolean
  scopes: string[]
}

export interface VaultNotification {
  id: string
  title: string
  message: string
  type: 'success' | 'warning' | 'error' | 'info'
  createdAt: string
  read: boolean
  actionHref?: string
  actionLabel?: string
}

export interface UserProfile {
  id: string
  fullName: string
  email: string
  role: string
  workspaceName: string
  plan: 'Starter' | 'Personal' | 'Team'
  storageQuotaBytes: number
  emailVerified: boolean
  twoFactorEnabled: boolean
  createdAt: string
  avatarInitials: string
}

export interface NotificationPreferences {
  backupCompleted: boolean
  backupFailed: boolean
  weeklyDigest: boolean
  storageThreshold: boolean
  securityAlerts: boolean
}

export interface StoragePreferences {
  compressionEnabled: boolean
  deduplicationEnabled: boolean
  encryptionAtRest: string
  retentionDays: number
  versionLimit: number
  autoTrashPurgeDays: number
}

export interface AnalyticsPoint {
  date: string
  storageGb: number
  backedUpGb: number
  backups: number
  successRate: number
}

export interface RecoveryActivityPoint {
  month: string
  restoredFiles: number
  rollbacks: number
}

export interface VaultState {
  items: VaultItem[]
  backups: BackupJob[]
  schedules: BackupSchedule[]
  snapshots: RecoverySnapshot[]
  recoveryHistory: RecoveryRecord[]
  services: ConnectedService[]
  notifications: VaultNotification[]
  notificationPrefs: NotificationPreferences
  storagePrefs: StoragePreferences
}
