import type { RecoveryRecord, RecoverySnapshot } from '@/types'
import { apiRequest } from './api'

export interface RestoreRequest {
  backupId: string
  fileId?: string
  versionId?: string
  destination: string
}

export const recoveryService = {
  async listSnapshots(): Promise<RecoverySnapshot[]> {
    const res = await apiRequest<{ snapshots: RecoverySnapshot[] }>('/recovery/snapshots')
    return res.snapshots
  },

  async listHistory(): Promise<RecoveryRecord[]> {
    const res = await apiRequest<{ history: RecoveryRecord[] }>('/recovery/history')
    return res.history
  },

  async restore(request: RestoreRequest): Promise<RecoveryRecord> {
    const res = await apiRequest<{ record: RecoveryRecord }>('/recovery/restore', {
      method: 'POST',
      body: JSON.stringify(request),
    })
    return res.record
  },
}
