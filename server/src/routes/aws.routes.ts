import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { prisma } from '../lib/prisma.js'
import { AppError } from '../lib/errors.js'
import { sseHub } from '../lib/sse.js'
import { createAndEmitNotification, recomputeStorageUsage } from '../lib/vaultHelpers.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import { s3Storage } from '../storage/s3.storage.js'
import { storageAdapter, sanitizeSegment } from '../storage/local.storage.js'
import { dynamoMetadata } from '../services/dynamo.service.js'
import { downloadFileFromDrive, getValidDriveAccessToken } from '../services/googleDrive.service.js'
import { getAutoBackupSummary, reconcilePendingDynamoSyncs } from '../services/backupWorker.js'

const router = Router()
router.use(requireAuth)

// GET /api/aws/status — Safe AWS configuration status & live readiness checks (zero credentials exposed)
router.get('/status', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const deepCheck = req.query.check === 'true'
    const summary = await getAutoBackupSummary(userId)

    let s3Health: { reachable: boolean; versioningStatus: string; error?: string } | null = null
    let dynamoHealth: { reachable: boolean; status: string; error?: string } | null = null

    if (deepCheck && env.HAS_AWS_S3) {
      s3Health = await s3Storage.verifyBucketConfig()
    }
    if (deepCheck && env.HAS_AWS_DYNAMODB) {
      dynamoHealth = await dynamoMetadata.verifyTable()
    }

    res.json({
      configured: env.HAS_AWS_PRIMARY,
      s3Configured: env.HAS_AWS_S3,
      dynamoConfigured: env.HAS_AWS_DYNAMODB,
      region: env.AWS_REGION || null,
      bucket: env.AWS_S3_BUCKET || null,
      table: env.AWS_DYNAMODB_TABLE || null,
      versioningEnabled: env.S3_VERSIONING_ENABLED,
      sse: env.AWS_S3_SSE,
      s3Health,
      dynamoHealth,
      summary,
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/aws/activity — Real backup & recovery history scoped to authenticated user
router.get('/activity', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    if (env.HAS_AWS_DYNAMODB) {
      const [backups, recoveries] = await Promise.all([
        dynamoMetadata.listUserBackups(userId, 50),
        dynamoMetadata.listUserRecoveries(userId, 50),
      ])
      res.json({ source: 'dynamodb', backups, recoveries })
      return
    }

    // Honest PostgreSQL fallback when DynamoDB is not configured yet
    const [autoJobs, recoveries] = await Promise.all([
      prisma.autoBackupJob.findMany({
        where: { userId },
        include: { file: { select: { name: true, sizeBytes: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 50,
      }),
      prisma.recoveryLog.findMany({
        where: { userId },
        orderBy: { restoredAt: 'desc' },
        take: 50,
      }),
    ])

    res.json({
      source: 'postgresql',
      backups: autoJobs.map((j) => ({
        backupId: j.id,
        userId: j.userId,
        fileId: j.fileId,
        originalFilename: j.originalFilename ?? j.file.name,
        provider: j.provider,
        status: j.status,
        cloudFileId: j.cloudFileId,
        sizeBytes: Number(j.backupSizeBytes ?? j.file.sizeBytes),
        startedAt: j.createdAt.toISOString(),
        completedAt: j.lastBackupAt?.toISOString() ?? null,
        errorMessage: j.errorMessage,
      })),
      recoveries: recoveries.map((r) => ({
        recoveryId: r.id,
        snapshotCode: r.snapshotCode,
        originalFilename: r.targetName,
        source: 'local',
        bytesRestored: Number(r.bytesRestored),
        status: r.status,
        restoredAt: r.restoredAt.toISOString(),
        destination: r.destination,
      })),
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/aws/files — Lists real S3 objects strictly under the authenticated user's prefix
router.get('/files', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    if (!env.HAS_AWS_S3) {
      res.json({ storageProvider: 'local', bucket: null, objects: [] })
      return
    }
    const objects = await s3Storage.listUserObjects(userId)
    res.json({
      storageProvider: 's3',
      bucket: env.AWS_S3_BUCKET,
      objects,
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/aws/files/:fileId/versions — Lists real S3 object versions (user ownership enforced)
router.get('/files/:fileId/versions', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const file = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.fileId), userId },
    })
    if (!file) throw new AppError('File not found.', 404)

    if (file.storageProvider !== 's3' || !file.s3ObjectKey) {
      res.json({
        storageProvider: file.storageProvider,
        bucket: null,
        key: null,
        versions: [],
        note: 'This file is stored locally and has no Amazon S3 versions yet.',
      })
      return
    }

    const versions = await s3Storage.listObjectVersions(file.s3ObjectKey)
    res.json({
      storageProvider: 's3',
      bucket: file.s3Bucket,
      key: file.s3ObjectKey,
      currentVersionId: file.s3VersionId,
      versions,
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/aws/files/:fileId/restore — Real S3 version restoration (updates DB + DynamoDB)
router.post('/files/:fileId/restore', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const body = z
      .object({
        versionId: z.string().optional(),
        destination: z.string().default('/Restored from S3'),
      })
      .parse(req.body ?? {})

    const file = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.fileId), userId },
    })
    if (!file) throw new AppError('File not found.', 404)
    if (file.storageProvider !== 's3' || !file.s3ObjectKey) {
      throw new AppError('This file is not stored in Amazon S3.', 400, 'NOT_IN_S3')
    }

    let sourceVersionId = body.versionId
    if (!sourceVersionId) {
      const versions = await s3Storage.listObjectVersions(file.s3ObjectKey)
      const latestContent = versions.find((v) => !v.isDeleteMarker)
      if (!latestContent) {
        throw new AppError('No recoverable Amazon S3 version found for this file.', 404)
      }
      sourceVersionId = latestContent.versionId
    }

    const restored = await s3Storage.restoreObjectVersion(file.s3ObjectKey, sourceVersionId)
    const head = await s3Storage.headObject(file.s3ObjectKey, restored.versionId)
    const now = new Date()

    await prisma.fileRecord.update({
      where: { id: file.id },
      data: {
        isDeleted: false,
        deletedAt: null,
        sizeBytes: BigInt(head.sizeBytes),
        s3VersionId: restored.versionId ?? file.s3VersionId,
        s3BackupStatus: 'completed',
        s3BackupAt: now,
        backupStatus: 'backed_up',
        lastBackedUpAt: now,
      },
    })

    const recoveryId = crypto.randomUUID()
    const log = await prisma.recoveryLog.create({
      data: {
        userId,
        snapshotCode: `S3-${sourceVersionId.slice(0, 8)}`,
        targetName: file.name,
        targetType: 'file',
        status: 'completed',
        bytesRestored: BigInt(head.sizeBytes),
        destination: body.destination,
      },
    })

    if (env.HAS_AWS_DYNAMODB) {
      try {
        await dynamoMetadata.putFileMetadata({
          userId,
          fileId: file.id,
          originalFilename: file.name,
          s3Bucket: file.s3Bucket ?? env.AWS_S3_BUCKET,
          s3ObjectKey: file.s3ObjectKey,
          s3VersionId: restored.versionId ?? file.s3VersionId,
          sizeBytes: head.sizeBytes,
          mimeType: file.mimeType,
          checksum: file.checksum,
          uploadTimestamp: file.createdAt.toISOString(),
          backupProvider: 'amazon_s3',
          backupStatus: 'completed',
          backupCompletedAt: now.toISOString(),
          recoveryStatus: 'completed',
          isDeleted: false,
        })
        if (restored.versionId) {
          await dynamoMetadata.putVersionMetadata({
            userId,
            fileId: file.id,
            versionId: restored.versionId,
            filename: file.name,
            s3Bucket: file.s3Bucket ?? env.AWS_S3_BUCKET,
            s3Key: file.s3ObjectKey,
            sizeBytes: head.sizeBytes,
            contentType: file.mimeType,
            checksum: file.checksum,
            createdAt: now.toISOString(),
            backupDestination: `s3://${file.s3Bucket ?? env.AWS_S3_BUCKET}/${file.s3ObjectKey}`,
          })
        }
        await dynamoMetadata.putRecoveryRecord({
          recoveryId,
          userId,
          fileId: file.id,
          originalFilename: file.name,
          source: 'amazon_s3',
          restoredVersionId: sourceVersionId,
          newVersionId: restored.versionId,
          bytesRestored: head.sizeBytes,
          status: 'completed',
          restoredAt: now.toISOString(),
          destination: body.destination,
        })
      } catch {
        await prisma.fileRecord.update({
          where: { id: file.id },
          data: { dynamoSynced: false },
        })
      }
    }

    await recomputeStorageUsage(userId)
    sseHub.emit(userId, 'recovery_completed', { id: log.id, fileId: file.id, source: 'amazon_s3' })
    sseHub.emit(userId, 'file_updated', { action: 's3_restore', id: file.id })
    await createAndEmitNotification(userId, {
      title: 'File restored from Amazon S3',
      message: `Restored “${file.name}” from S3 version ${sourceVersionId.slice(0, 10)}.`,
      type: 'success',
      actionHref: '/app/recovery',
      actionLabel: 'View history',
    })

    res.json({
      ok: true,
      fileId: file.id,
      restoredVersionId: sourceVersionId,
      newVersionId: restored.versionId,
      bytesRestored: head.sizeBytes,
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/aws/files/:fileId/restore-drive — Separate Google Drive recovery path
router.post('/files/:fileId/restore-drive', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const file = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.fileId), userId },
      include: { autoBackupJobs: { where: { status: 'completed', cloudFileId: { not: null } }, orderBy: { lastBackupAt: 'desc' }, take: 1 } },
    })
    if (!file) throw new AppError('File not found.', 404)

    const driveJob = file.autoBackupJobs[0]
    if (!driveJob?.cloudFileId) {
      throw new AppError('No confirmed Google Drive backup exists for this file.', 404, 'NO_DRIVE_BACKUP')
    }

    const { accessToken } = await getValidDriveAccessToken(userId)
    const buffer = await downloadFileFromDrive(accessToken, driveJob.cloudFileId)
    const now = new Date()

    let newVersionId: string | null = null
    if (env.HAS_AWS_S3) {
      const s3Res = await s3Storage.uploadObject({
        userId,
        fileId: file.id,
        filename: file.name,
        buffer,
        mimeType: file.mimeType,
        existingKey: file.s3ObjectKey,
      })
      newVersionId = s3Res.versionId
      await prisma.fileRecord.update({
        where: { id: file.id },
        data: {
          isDeleted: false,
          deletedAt: null,
          storageProvider: 's3',
          s3Bucket: s3Res.bucket,
          s3ObjectKey: s3Res.key,
          s3VersionId: s3Res.versionId,
          s3BackupStatus: 'completed',
          s3BackupAt: now,
          sizeBytes: BigInt(s3Res.sizeBytes),
          checksum: s3Res.checksum,
          backupStatus: 'backed_up',
          lastBackedUpAt: now,
        },
      })
    } else {
      const key = file.storageKey ?? `users/${userId}/live/${file.id}-${sanitizeSegment(file.name)}`
      const stored = await storageAdapter.saveBuffer(key, buffer)
      await prisma.fileRecord.update({
        where: { id: file.id },
        data: {
          isDeleted: false,
          deletedAt: null,
          storageKey: stored.storageKey,
          sizeBytes: BigInt(stored.sizeBytes),
          checksum: stored.checksum,
          backupStatus: 'backed_up',
          lastBackedUpAt: now,
        },
      })
    }

    const log = await prisma.recoveryLog.create({
      data: {
        userId,
        snapshotCode: `GDRIVE-${driveJob.cloudFileId.slice(0, 8)}`,
        targetName: file.name,
        targetType: 'file',
        status: 'completed',
        bytesRestored: BigInt(buffer.byteLength),
        destination: env.HAS_AWS_S3 ? 'Amazon S3 (from Google Drive)' : 'Local Storage (from Google Drive)',
      },
    })

    if (env.HAS_AWS_DYNAMODB) {
      try {
        await dynamoMetadata.putRecoveryRecord({
          recoveryId: crypto.randomUUID(),
          userId,
          fileId: file.id,
          originalFilename: file.name,
          source: 'google_drive',
          restoredVersionId: driveJob.cloudFileId,
          newVersionId,
          bytesRestored: buffer.byteLength,
          status: 'completed',
          restoredAt: now.toISOString(),
          destination: env.HAS_AWS_S3 ? 'Amazon S3' : 'Local Storage',
        })
      } catch {
        // Non-fatal
      }
    }

    await recomputeStorageUsage(userId)
    sseHub.emit(userId, 'recovery_completed', { id: log.id, fileId: file.id, source: 'google_drive' })
    sseHub.emit(userId, 'file_updated', { action: 'drive_restore', id: file.id })
    await createAndEmitNotification(userId, {
      title: 'File recovered from Google Drive',
      message: `Recovered “${file.name}” from Google Drive backup.`,
      type: 'success',
      actionHref: '/app/recovery',
      actionLabel: 'View history',
    })

    res.json({ ok: true, fileId: file.id, bytesRestored: buffer.byteLength, source: 'google_drive' })
  } catch (err) {
    next(err)
  }
})

// POST /api/aws/reconcile — Retries syncing any S3 files with dynamoSynced=false into DynamoDB
router.post('/reconcile', async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await reconcilePendingDynamoSyncs(req.userId!)
    res.json(result)
  } catch (err) {
    next(err)
  }
})

export default router
