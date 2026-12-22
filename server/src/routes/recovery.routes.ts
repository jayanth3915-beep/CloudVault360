import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { AppError } from '../lib/errors.js'
import { sseHub } from '../lib/sse.js'
import { createAndEmitNotification, recomputeStorageUsage } from '../lib/vaultHelpers.js'
import { storageAdapter } from '../storage/local.storage.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

// GET /api/recovery/snapshots — Real backups with actual backed-up FileVersion entries
router.get('/snapshots', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const backups = await prisma.backup.findMany({
      where: { userId, status: 'completed' },
      include: {
        versions: {
          include: {
            file: { select: { id: true, name: true, category: true, parentId: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { completedAt: 'desc' },
    })

    const snapshots = backups.map((b) => ({
      id: b.id,
      backupJobId: b.id,
      code: b.snapshotCode,
      label: b.name,
      createdAt: (b.completedAt ?? b.startedAt).toISOString(),
      fileCount: b.versions.length,
      totalSizeBytes: Number(b.sizeBytes),
      integrityVerified: b.integrityVerified,
      includedItems: b.versions.map((v) => ({
        itemId: v.fileId,
        versionId: v.id,
        name: v.file.name,
        path: v.file.parentId ? '/Folder' : '/',
        category: v.file.category,
        sizeBytes: Number(v.sizeBytes),
        versionNumber: v.versionNumber,
        checksum: v.checksum,
      })),
    }))

    res.json({ snapshots })
  } catch (err) {
    next(err)
  }
})

// GET /api/recovery/history
router.get('/history', async (req: AuthenticatedRequest, res, next) => {
  try {
    const logs = await prisma.recoveryLog.findMany({
      where: { userId: req.userId! },
      orderBy: { restoredAt: 'desc' },
    })

    res.json({
      history: logs.map((r) => ({
        id: r.id,
        snapshotCode: r.snapshotCode,
        targetName: r.targetName,
        targetType: r.targetType,
        versionNumber: r.versionNumber ?? undefined,
        restoredAt: r.restoredAt.toISOString(),
        status: r.status,
        bytesRestored: Number(r.bytesRestored),
        destination: r.destination,
        isSimulated: false,
      })),
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/recovery/restore — Actually restores bytes from versioned backup copy on disk!
router.post('/restore', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const body = z
      .object({
        backupId: z.string().min(1),
        fileId: z.string().optional(),
        versionId: z.string().optional(),
        destination: z.string().default('/Restored'),
      })
      .parse(req.body)

    const backup = await prisma.backup.findFirst({
      where: { id: body.backupId, userId },
      include: {
        versions: {
          include: { file: true },
        },
      },
    })
    if (!backup) throw new AppError('Backup snapshot not found.', 404)

    const targetVersions = body.versionId
      ? backup.versions.filter((v) => v.id === body.versionId)
      : body.fileId
        ? backup.versions.filter((v) => v.fileId === body.fileId)
        : backup.versions

    if (targetVersions.length === 0) {
      throw new AppError('No backed-up file versions matched this restore request.', 404)
    }

    let bytesRestored = BigInt(0)
    for (const v of targetVersions) {
      if (!v.file.storageKey) continue
      const exists = await storageAdapter.exists(v.storageKey)
      if (!exists) {
        throw new AppError(`Backup copy missing on disk for ${v.file.name}.`, 404)
      }
      // Restore actual stored bytes back to the live storage path
      const restored = await storageAdapter.copyObject(v.storageKey, v.file.storageKey)
      await prisma.fileRecord.update({
        where: { id: v.fileId },
        data: {
          isDeleted: false,
          deletedAt: null,
          sizeBytes: BigInt(restored.sizeBytes),
          checksum: restored.checksum,
          backupStatus: 'backed_up',
          lastBackedUpAt: new Date(),
        },
      })
      bytesRestored += BigInt(restored.sizeBytes)
    }

    const single = targetVersions.length === 1 ? targetVersions[0] : null
    const log = await prisma.recoveryLog.create({
      data: {
        userId,
        backupId: backup.id,
        snapshotCode: backup.snapshotCode,
        targetName: single ? single.file.name : backup.name,
        targetType: single ? 'file' : 'snapshot',
        versionNumber: single?.versionNumber ?? null,
        status: 'completed',
        bytesRestored,
        destination: body.destination,
      },
    })

    await recomputeStorageUsage(userId)

    const formatted = {
      id: log.id,
      snapshotCode: log.snapshotCode,
      targetName: log.targetName,
      targetType: log.targetType,
      versionNumber: log.versionNumber ?? undefined,
      restoredAt: log.restoredAt.toISOString(),
      status: log.status,
      bytesRestored: Number(log.bytesRestored),
      destination: log.destination,
      isSimulated: false,
    }

    sseHub.emit(userId, 'recovery_completed', formatted)
    await createAndEmitNotification(userId, {
      title: 'File restore completed',
      message: `Restored actual contents of “${log.targetName}” from ${backup.snapshotCode}.`,
      type: 'success',
      actionHref: '/app/recovery',
      actionLabel: 'View history',
    })

    res.json({ record: formatted })
  } catch (err) {
    next(err)
  }
})

export default router
