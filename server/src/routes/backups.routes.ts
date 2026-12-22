import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { AppError } from '../lib/errors.js'
import { sseHub } from '../lib/sse.js'
import { createAndEmitNotification, recomputeStorageUsage } from '../lib/vaultHelpers.js'
import { sanitizeSegment, storageAdapter } from '../storage/local.storage.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import {
  formatAutoBackupJob,
  getAutoBackupSummary,
  kickBackupWorker,
  reconcileUserDriveBackups,
} from '../services/backupWorker.js'

const router = Router()
router.use(requireAuth)

function formatBackup(b: {
  id: string
  name: string
  snapshotCode: string
  type: string
  status: string
  startedAt: Date
  completedAt: Date | null
  durationSec: number
  fileCount: number
  sizeBytes: bigint
  integrityVerified: boolean
  checksum: string
  targetLocation: string
  errorMessage: string | null
  includedPaths: unknown
}) {
  return {
    id: b.id,
    name: b.name,
    snapshotCode: b.snapshotCode,
    type: b.type,
    status: b.status,
    startedAt: b.startedAt.toISOString(),
    completedAt: b.completedAt?.toISOString() ?? null,
    durationSec: b.durationSec,
    fileCount: b.fileCount,
    sizeBytes: Number(b.sizeBytes),
    integrityVerified: b.integrityVerified,
    checksum: b.checksum,
    targetRegion: b.targetLocation,
    errorMessage: b.errorMessage ?? undefined,
    includedPaths: Array.isArray(b.includedPaths) ? b.includedPaths : ['/'],
    isSimulated: false,
  }
}

function computeNextRun(frequency: string): Date {
  const next = new Date()
  if (frequency === 'hourly') next.setHours(next.getHours() + 1)
  else if (frequency === 'weekly') next.setDate(next.getDate() + 7)
  else if (frequency === 'monthly') next.setMonth(next.getMonth() + 1)
  else next.setDate(next.getDate() + 1)
  return next
}

// GET /api/backups
router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const backups = await prisma.backup.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
    })
    res.json({ backups: backups.map(formatBackup) })
  } catch (err) {
    next(err)
  }
})

// POST /api/backups — Executes a REAL physical backup copy of user files + FileVersion rows
router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const startedAt = new Date()
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } })
    const count = await prisma.backup.count({ where: { userId } })
    const snapshotCode = `SNP-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`
    const requestedName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 140)
        : 'Manual Workspace Backup'

    const activeFiles = await prisma.fileRecord.findMany({
      where: { userId, isDeleted: false, category: { not: 'folder' } },
      include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
    })

    const backup = await prisma.backup.create({
      data: {
        userId,
        name: requestedName,
        snapshotCode,
        type: 'manual',
        status: 'in_progress',
        startedAt,
        fileCount: activeFiles.length,
        targetLocation: 'Local Storage Adapter',
        includedPaths: ['/'],
      },
    })

    sseHub.emit(userId, 'backup_progress', {
      id: backup.id,
      snapshotCode,
      progress: 10,
      status: 'in_progress',
    })

    let totalBytes = BigInt(0)
    const compositeHasher = crypto.createHash('sha256')
    let processed = 0
    let failedFiles = 0

    for (const file of activeFiles) {
      try {
        if (!file.storageKey || !(await storageAdapter.exists(file.storageKey))) {
          failedFiles += 1
          await prisma.fileRecord.update({
            where: { id: file.id },
            data: { backupStatus: 'failed' },
          })
          continue
        }

        const nextVer = (file.versions[0]?.versionNumber ?? 0) + 1
        const backupKey = `users/${userId}/backups/${snapshotCode}/${file.id}-v${nextVer}-${sanitizeSegment(file.name)}`
        const copied = await storageAdapter.copyObject(file.storageKey, backupKey)

        await prisma.fileVersion.create({
          data: {
            fileId: file.id,
            backupId: backup.id,
            versionNumber: nextVer,
            sizeBytes: BigInt(copied.sizeBytes),
            checksum: copied.checksum,
            storageKey: copied.storageKey,
            note: `Backup ${snapshotCode}`,
            authorName: user?.fullName ?? 'Owner',
          },
        })

        await prisma.fileRecord.update({
          where: { id: file.id },
          data: {
            backupStatus: 'backed_up',
            lastBackedUpAt: new Date(),
            checksum: copied.checksum,
          },
        })

        totalBytes += BigInt(copied.sizeBytes)
        compositeHasher.update(copied.checksum)
      } catch {
        failedFiles += 1
        await prisma.fileRecord.update({
          where: { id: file.id },
          data: { backupStatus: 'failed' },
        })
      }

      processed += 1
      const progress = activeFiles.length > 0 ? Math.round((processed / activeFiles.length) * 90) + 5 : 100
      sseHub.emit(userId, 'backup_progress', {
        id: backup.id,
        snapshotCode,
        progress,
        status: 'in_progress',
      })
    }

    const completedAt = new Date()
    const durationSec = Math.max(1, Math.round((completedAt.getTime() - startedAt.getTime()) / 1000))
    const finalStatus = failedFiles > 0 && failedFiles === activeFiles.length && activeFiles.length > 0 ? 'failed' : 'completed'
    const digest = activeFiles.length > 0 ? compositeHasher.digest('hex') : crypto.createHash('sha256').update(snapshotCode).digest('hex')

    const updatedBackup = await prisma.backup.update({
      where: { id: backup.id },
      data: {
        status: finalStatus,
        completedAt,
        durationSec,
        fileCount: activeFiles.length - failedFiles,
        sizeBytes: totalBytes,
        integrityVerified: finalStatus === 'completed',
        checksum: digest.slice(0, 24),
        errorMessage: failedFiles > 0 ? `${failedFiles} file(s) could not be read from local storage.` : null,
      },
    })

    await recomputeStorageUsage(userId)

    const formatted = formatBackup(updatedBackup)
    if (finalStatus === 'completed') {
      sseHub.emit(userId, 'backup_completed', formatted)
      await createAndEmitNotification(userId, {
        title: `Backup ${snapshotCode} completed`,
        message: `Created real versioned copies for ${updatedBackup.fileCount} file(s) with SHA-256 verification.`,
        type: 'success',
        actionHref: '/app/backups',
        actionLabel: 'Inspect backup',
      })
    } else {
      sseHub.emit(userId, 'backup_failed', formatted)
      await createAndEmitNotification(userId, {
        title: `Backup ${snapshotCode} failed`,
        message: updatedBackup.errorMessage ?? 'Backup encountered an error.',
        type: 'error',
        actionHref: '/app/backups',
        actionLabel: 'Review details',
      })
    }

    res.status(201).json({ backup: formatted })
  } catch (err) {
    next(err)
  }
})

// Schedules CRUD
router.get('/schedules', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schedules = await prisma.backupJob.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
    })
    res.json({ schedules })
  } catch (err) {
    next(err)
  }
})

router.post('/schedules', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = z
      .object({
        label: z.string().min(2).max(120),
        frequency: z.enum(['hourly', 'daily', 'weekly', 'monthly']),
        timeOfDay: z.string().min(2).max(10),
        retentionDays: z.coerce.number().int().min(7).max(365),
        enabled: z.boolean().default(true),
        includePaths: z.array(z.string()).default(['/']),
      })
      .parse(req.body)

    const created = await prisma.backupJob.create({
      data: {
        userId: req.userId!,
        ...data,
        nextRunAt: computeNextRun(data.frequency),
      },
    })
    res.status(201).json({ schedule: created })
  } catch (err) {
    next(err)
  }
})

router.patch('/schedules/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const existing = await prisma.backupJob.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    })
    if (!existing) throw new AppError('Schedule not found.', 404)

    const patch = z
      .object({
        enabled: z.boolean().optional(),
        label: z.string().min(2).max(120).optional(),
        frequency: z.enum(['hourly', 'daily', 'weekly', 'monthly']).optional(),
        timeOfDay: z.string().optional(),
        retentionDays: z.coerce.number().int().min(7).max(365).optional(),
      })
      .parse(req.body)

    const updated = await prisma.backupJob.update({
      where: { id: existing.id },
      data: {
        ...patch,
        ...(patch.frequency ? { nextRunAt: computeNextRun(patch.frequency) } : {}),
      },
    })
    res.json({ schedule: updated })
  } catch (err) {
    next(err)
  }
})

router.delete('/schedules/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const existing = await prisma.backupJob.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    })
    if (!existing) throw new AppError('Schedule not found.', 404)
    await prisma.backupJob.delete({ where: { id: existing.id } })
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

// GET /api/backups/auto-jobs — Persistent Google Drive automatic backup queue & summary
router.get('/auto-jobs', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const [jobs, summary] = await Promise.all([
      prisma.autoBackupJob.findMany({
        where: { userId },
        include: {
          file: { select: { name: true, sizeBytes: true, category: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 100,
      }),
      getAutoBackupSummary(userId),
    ])

    res.json({
      jobs: jobs.map(formatAutoBackupJob),
      summary,
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/backups/file/:fileId — Retrieve Google Drive backup status for a specific user-owned file
router.get('/file/:fileId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const file = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.fileId), userId },
      select: {
        id: true,
        name: true,
        sizeBytes: true,
        checksum: true,
        backupStatus: true,
        lastBackedUpAt: true,
        autoBackupJobs: {
          orderBy: { updatedAt: 'desc' },
          take: 5,
          include: {
            file: { select: { name: true, sizeBytes: true, category: true } },
          },
        },
      },
    })
    if (!file) throw new AppError('File not found.', 404)

    const latestJob = file.autoBackupJobs[0] ?? null
    res.json({
      fileId: file.id,
      fileName: file.name,
      fileSizeBytes: Number(file.sizeBytes),
      checksum: file.checksum,
      latestBackup: latestJob ? formatAutoBackupJob(latestJob) : null,
      history: file.autoBackupJobs.map(formatAutoBackupJob),
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/backups/reconcile — Safely match existing files against actual Google Drive folder contents
router.post('/reconcile', async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await reconcileUserDriveBackups(req.userId!)
    res.json(result)
  } catch (err) {
    next(err)
  }
})

// POST /api/backups/auto-jobs/:id/retry — Re-queue a failed auto-backup job idempotently
router.post('/auto-jobs/:id/retry', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const existing = await prisma.autoBackupJob.findFirst({
      where: { id: String(req.params.id), userId },
    })
    if (!existing) throw new AppError('Auto-backup job not found.', 404)

    const driveConfig = await prisma.connectedServiceConfig.findUnique({
      where: { userId_serviceId: { userId, serviceId: 'google_drive' } },
      select: { status: true, autoBackupEnabled: true },
    })
    if (!driveConfig || driveConfig.status !== 'connected') {
      throw new AppError(
        'Google Drive is disconnected. Connect Google Drive in Connected Services before retrying.',
        409,
        'DRIVE_DISCONNECTED',
      )
    }

    const updated = await prisma.autoBackupJob.update({
      where: { id: existing.id },
      data: {
        status: 'pending',
        retryCount: 0,
        nextRunAt: new Date(),
        errorMessage: null,
      },
      include: {
        file: { select: { name: true, sizeBytes: true, category: true } },
      },
    })

    await prisma.fileRecord.update({
      where: { id: existing.fileId },
      data: { backupStatus: 'pending' },
    })

    sseHub.emit(userId, 'auto_backup_updated', formatAutoBackupJob(updated))
    sseHub.emit(userId, 'file_updated', { action: 'auto_backup_retry', id: existing.fileId })
    kickBackupWorker()

    res.json({ job: formatAutoBackupJob(updated) })
  } catch (err) {
    next(err)
  }
})

export default router
