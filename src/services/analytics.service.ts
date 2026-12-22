import { apiRequest } from './api'

export interface AnalyticsSummary {
  usage: {
    usedBytes: number
    quotaBytes: number
    utilizationPct: number
    trashBytes: number
    totalFiles: number
    totalFolders: number
    backedUpFiles: number
    pendingFiles: number
    failedFiles: number
  }
  health: {
    score: number
    label: string
    completedCount: number
    failedCount: number
  }
  distribution: Array<{
    name: string
    valueMb: number
    count: number
    color: string
  }>
  timeline: Array<{
    date: string
    storageMb: number
    backedUpMb: number
    backups: number
    successRate: number
  }>
  recoveryActivity: Array<{
    month: string
    restoredFiles: number
    rollbacks: number
  }>
}

export const analyticsService = {
  async getSummary(): Promise<AnalyticsSummary> {
    return apiRequest<AnalyticsSummary>('/analytics/summary')
  },
}
