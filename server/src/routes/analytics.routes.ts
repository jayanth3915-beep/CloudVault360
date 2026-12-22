import { Router } from 'express'
import { prisma } from '../lib/prisma.js'
import { recomputeStorageUsage } from '../lib/vaultHelpers.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

// GET /api/analytics/summary — Real PostgreSQL aggregates
router.get('/summary', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { storageQuotaBytes: true },
    })
    const quotaBytes = Number(user?.storageQuotaBytes ?? BigInt(26843545600))

    const usage = await recomputeStorageUsage(userId, { emit: false })
    const [files, backups, recoveryLogs] = await Promise.all([
      prisma.fileRecord.findMany({
        where: { userId, isDeleted: false, category: { not: 'folder' } },
        select: { category: true, sizeBytes: true },
      }),
      prisma.backup.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true, sizeBytes: true, status: true, fileCount: true },
      }),
      prisma.recoveryLog.findMany({
        where: { userId },
        orderBy: { restoredAt: 'asc' },
        select: { restoredAt: true, targetType: true },
      }),
    ])

    const usedBytes = Number(usage.usedBytes)
    const utilizationPct =
      quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10) : 0

    // Real file distribution by category
    const buckets: Record<string, { bytes: number; count: number; color: string }> = {
      Documents: { bytes: 0, count: 0, color: '#1A53DD' },
      Media: { bytes: 0, count: 0, color: '#1748D1' },
      Archives: { bytes: 0, count: 0, color: '#B9CCEF' },
      Code: { bytes: 0, count: 0, color: '#060C2E' },
    }
    for (const f of files) {
      const sz = Number(f.sizeBytes)
      if (f.category === 'image' || f.category === 'audio') {
        buckets.Media.bytes += sz
        buckets.Media.count += 1
      } else if (f.category === 'archive') {
        buckets.Archives.bytes += sz
        buckets.Archives.count += 1
      } else if (f.category === 'code') {
        buckets.Code.bytes += sz
        buckets.Code.count += 1
      } else {
        buckets.Documents.bytes += sz
        buckets.Documents.count += 1
      }
    }

    const distribution = Object.entries(buckets).map(([name, info]) => ({
      name,
      valueMb: Math.round((info.bytes / (1024 * 1024)) * 100) / 100,
      count: info.count,
      color: info.color,
    }))

    // Real backup success rate
    const finished = backups.filter((b) => b.status === 'completed' || b.status === 'failed')
    const completedCount = finished.filter((b) => b.status === 'completed').length
    const failedCount = finished.length - completedCount
    const successRate = finished.length === 0 ? 100 : Math.round((completedCount / finished.length) * 1000) / 10

    // Group backups by date for real timeline chart
    const dayMap = new Map<string, { date: string; storageMb: number; backedUpMb: number; backups: number; completed: number; total: number }>()
    for (const b of backups) {
      const date = b.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      const cur = dayMap.get(date) ?? { date, storageMb: 0, backedUpMb: 0, backups: 0, completed: 0, total: 0 }
      const mb = Math.round((Number(b.sizeBytes) / (1024 * 1024)) * 100) / 100
      cur.backedUpMb = Math.max(cur.backedUpMb, mb)
      cur.storageMb = Math.max(cur.storageMb, Math.round((usedBytes / (1024 * 1024)) * 100) / 100)
      cur.backups += 1
      cur.total += 1
      if (b.status === 'completed') cur.completed += 1
      dayMap.set(date, cur)
    }

    const timeline = Array.from(dayMap.values()).map((d) => ({
      date: d.date,
      storageMb: d.storageMb,
      backedUpMb: d.backedUpMb,
      backups: d.backups,
      successRate: d.total === 0 ? 100 : Math.round((d.completed / d.total) * 1000) / 10,
    }))

    // Group recovery logs by month
    const monthMap = new Map<string, { month: string; restoredFiles: number; rollbacks: number }>()
    for (const r of recoveryLogs) {
      const month = r.restoredAt.toLocaleDateString('en-US', { month: 'short' })
      const cur = monthMap.get(month) ?? { month, restoredFiles: 0, rollbacks: 0 }
      cur.restoredFiles += 1
      if (r.targetType === 'snapshot') cur.rollbacks += 1
      monthMap.set(month, cur)
    }

    res.json({
      usage: {
        usedBytes,
        quotaBytes,
        utilizationPct,
        trashBytes: Number(usage.trashBytes),
        totalFiles: usage.totalFiles,
        totalFolders: usage.totalFolders,
        backedUpFiles: usage.backedUpFiles,
        pendingFiles: usage.pendingFiles,
        failedFiles: usage.failedFiles,
      },
      health: {
        score: successRate,
        label: successRate >= 95 ? 'Excellent' : successRate >= 80 ? 'Healthy' : 'Needs Review',
        completedCount,
        failedCount,
      },
      distribution,
      timeline,
      recoveryActivity: Array.from(monthMap.values()),
    })
  } catch (err) {
    next(err)
  }
})

export default router
