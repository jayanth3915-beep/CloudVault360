import type { AutoBackupJob, AutoBackupSummary, BackupJob, BackupSchedule } from '@/types'
import { apiRequest } from './api'

export const backupService = {
  async listBackups(): Promise<BackupJob[]> {
    const res = await apiRequest<{ backups: BackupJob[] }>('/backups')
    return res.backups
  },

  async createBackup(name?: string): Promise<BackupJob> {
    const res = await apiRequest<{ backup: BackupJob }>('/backups', {
      method: 'POST',
      body: JSON.stringify({ name }),
    })
    return res.backup
  },

  async listSchedules(): Promise<BackupSchedule[]> {
    const res = await apiRequest<{ schedules: BackupSchedule[] }>('/backups/schedules')
    return res.schedules
  },

  async createSchedule(
    payload: Omit<BackupSchedule, 'id' | 'lastRunAt' | 'nextRunAt'>,
  ): Promise<BackupSchedule> {
    const res = await apiRequest<{ schedule: BackupSchedule }>('/backups/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    return res.schedule
  },

  async updateSchedule(
    id: string,
    patch: Partial<Pick<BackupSchedule, 'enabled' | 'label' | 'frequency' | 'timeOfDay' | 'retentionDays'>>,
  ): Promise<BackupSchedule> {
    const res = await apiRequest<{ schedule: BackupSchedule }>(
      `/backups/schedules/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
    )
    return res.schedule
  },

  async deleteSchedule(id: string): Promise<void> {
    await apiRequest(`/backups/schedules/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  async listAutoJobs(): Promise<{ jobs: AutoBackupJob[]; summary: AutoBackupSummary }> {
    return apiRequest<{ jobs: AutoBackupJob[]; summary: AutoBackupSummary }>('/backups/auto-jobs')
  },

  async retryAutoJob(id: string): Promise<AutoBackupJob> {
    const res = await apiRequest<{ job: AutoBackupJob }>(
      `/backups/auto-jobs/${encodeURIComponent(id)}/retry`,
      { method: 'POST' },
    )
    return res.job
  },

  async getFileBackupStatus(fileId: string): Promise<{
    fileId: string
    fileName: string
    fileSizeBytes: number
    checksum: string
    latestBackup: AutoBackupJob | null
    history: AutoBackupJob[]
  }> {
    return apiRequest(`/backups/file/${encodeURIComponent(fileId)}`)
  },

  async reconcileDriveBackups(): Promise<{
    folderId: string
    driveFilesFound: number
    matchedCount: number
    unmatchedCount: number
    summary: AutoBackupSummary
  }> {
    return apiRequest('/backups/reconcile', { method: 'POST' })
  },
}
