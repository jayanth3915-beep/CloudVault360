import type { AwsStatus, S3ObjectVersion } from '@/types'
import { apiRequest } from './api'

export interface AwsActivityItem {
  backupId: string
  fileId: string
  originalFilename: string
  provider: string
  status: string
  s3VersionId?: string | null
  cloudFileId?: string | null
  sizeBytes: number
  startedAt: string
  completedAt: string | null
  errorMessage?: string | null
}

export const awsService = {
  async getStatus(deepCheck = false): Promise<AwsStatus> {
    return apiRequest<AwsStatus>(`/aws/status${deepCheck ? '?check=true' : ''}`)
  },

  async getActivity(): Promise<{
    source: 'dynamodb' | 'postgresql'
    backups: AwsActivityItem[]
    recoveries: Array<{
      recoveryId: string
      originalFilename: string
      source: string
      bytesRestored: number
      status: string
      restoredAt: string
      destination: string
    }>
  }> {
    return apiRequest('/aws/activity')
  },

  async listFileVersions(fileId: string): Promise<{
    storageProvider: string
    bucket: string | null
    key: string | null
    currentVersionId?: string | null
    versions: S3ObjectVersion[]
    note?: string
  }> {
    return apiRequest(`/aws/files/${encodeURIComponent(fileId)}/versions`)
  },

  async restoreS3Version(fileId: string, versionId?: string): Promise<{
    ok: boolean
    restoredVersionId: string
    newVersionId: string | null
    bytesRestored: number
  }> {
    return apiRequest(`/aws/files/${encodeURIComponent(fileId)}/restore`, {
      method: 'POST',
      body: JSON.stringify({ versionId }),
    })
  },

  async restoreFromDrive(fileId: string): Promise<{
    ok: boolean
    bytesRestored: number
    source: 'google_drive'
  }> {
    return apiRequest(`/aws/files/${encodeURIComponent(fileId)}/restore-drive`, {
      method: 'POST',
    })
  },

  async reconcileDynamo(): Promise<{ syncedCount: number; failedCount: number }> {
    return apiRequest('/aws/reconcile', { method: 'POST' })
  },
}
