import crypto from 'node:crypto'
import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { env } from '../config/env.js'
import { prisma } from '../lib/prisma.js'
import { AppError, serializeBigInt } from '../lib/errors.js'
import { sseHub } from '../lib/sse.js'
import {
  createAndEmitNotification,
  inferCategory,
  recomputeStorageUsage,
} from '../lib/vaultHelpers.js'
import { sanitizeSegment, storageAdapter } from '../storage/local.storage.js'
import { s3Storage } from '../storage/s3.storage.js'
import { dynamoMetadata } from '../services/dynamo.service.js'
import { logger } from '../lib/logger.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import { enqueueAutoBackupJob, formatAutoBackupJob } from '../services/backupWorker.js'

const router = Router()

const BLOCKED_EXTENSIONS = /\.(exe|bat|cmd|msi|dll|scr|com|pif|vbs|ps1|sh)$/i
const BLOCKED_MIME_TYPES = new Set([
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-dosexec',
  'application/x-sh',
])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_FILE_SIZE_BYTES,
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    if (BLOCKED_EXTENSIONS.test(file.originalname) || BLOCKED_MIME_TYPES.has(file.mimetype)) {
      cb(new AppError(`Executable file type is not permitted: ${file.originalname}`, 400, 'BLOCKED_FILE_TYPE'))
      return
    }
    cb(null, true)
  },
})

function formatFileRow(file: {
  id: string
  parentId: string | null
  name: string
  category: string
  mimeType: string
  sizeBytes: bigint
  checksum: string
  storageKey: string | null
  storageProvider: string
  s3Bucket: string | null
  s3ObjectKey: string | null
  s3VersionId: string | null
  s3BackupStatus: string
  s3BackupAt: Date | null
  s3ErrorMessage: string | null
  dynamoSynced: boolean
  description: string | null
  backupStatus: string
  lastBackedUpAt: Date | null
  isStarred: boolean
  isDeleted: boolean
  deletedAt: Date | null
  createdAt: Date
  updatedAt: Date
  versions?: Array<{
    id: string
    versionNumber: number
    sizeBytes: bigint
    checksum: string
    note: string
    authorName: string
    backupId: string | null
    createdAt: Date
  }>
  autoBackupJobs?: Array<{
    id: string
    fileId: string
    originalFilename: string | null
    provider: string
    cloudFileId: string | null
    cloudFolderId: string | null
    status: string
    retryCount: number
    maxRetries: number
    nextRunAt: Date
    lastBackupAt: Date | null
    backupSizeBytes: bigint | null
    errorMessage: string | null
    backupLocation: string
    createdAt: Date
    updatedAt: Date
  }>
}, ownerName: string) {
  const latestAutoBackup = file.autoBackupJobs?.[0]
  return {
    id: file.id,
    name: file.name,
    parentId: file.parentId,
    category: file.category,
    mimeType: file.mimeType,
    sizeBytes: Number(file.sizeBytes),
    checksum: file.checksum,
    storageKey: file.storageKey ?? undefined,
    storageProvider: file.storageProvider,
    s3Bucket: file.s3Bucket,
    s3ObjectKey: file.s3ObjectKey,
    s3VersionId: file.s3VersionId,
    s3BackupStatus: file.s3BackupStatus,
    s3BackupAt: file.s3BackupAt?.toISOString() ?? null,
    s3ErrorMessage: file.s3ErrorMessage,
    dynamoSynced: file.dynamoSynced,
    description: file.description ?? undefined,
    backupStatus: file.backupStatus,
    lastBackedUpAt: file.lastBackedUpAt?.toISOString() ?? null,
    isStarred: file.isStarred,
    isDeleted: file.isDeleted,
    deletedAt: file.deletedAt?.toISOString() ?? null,
    createdAt: file.createdAt.toISOString(),
    modifiedAt: file.updatedAt.toISOString(),
    owner: ownerName,
    autoBackup: latestAutoBackup ? formatAutoBackupJob(latestAutoBackup) : null,
    versions: (file.versions ?? []).map((v) => ({
      id: v.id,
      versionNumber: v.versionNumber,
      sizeBytes: Number(v.sizeBytes),
      checksum: v.checksum,
      note: v.note,
      author: v.authorName,
      snapshotId: v.backupId ?? 'initial',
      createdAt: v.createdAt.toISOString(),
    })),
  }
}

router.use(requireAuth)

// GET /api/files?deleted=false
router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } })
    const includeAll = req.query.all === 'true'
    const onlyDeleted = req.query.deleted === 'true'

    const where = includeAll ? { userId } : { userId, isDeleted: onlyDeleted }
    const rows = await prisma.fileRecord.findMany({
      where,
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        autoBackupJobs: { orderBy: { updatedAt: 'desc' }, take: 1 },
      },
      orderBy: { updatedAt: 'desc' },
    })

    const ownerName = user?.fullName ?? 'Owner'
    res.json({ items: rows.map((r) => formatFileRow(r, ownerName)) })
  } catch (err) {
    next(err)
  }
})

// POST /api/files/folder
router.post('/folder', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const { name, parentId } = z
      .object({
        name: z.string().min(1).max(160),
        parentId: z.string().nullable().optional(),
      })
      .parse(req.body)

    if (parentId) {
      const parent = await prisma.fileRecord.findFirst({
        where: { id: parentId, userId, category: 'folder', isDeleted: false },
      })
      if (!parent) throw new AppError('Parent folder not found.', 404)
    }

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } })
    const checksum = crypto
      .createHash('sha256')
      .update(`folder:${userId}:${name}:${Date.now()}`)
      .digest('hex')

    const folder = await prisma.fileRecord.create({
      data: {
        userId,
        parentId: parentId ?? null,
        name: name.trim(),
        category: 'folder',
        mimeType: 'inode/directory',
        sizeBytes: BigInt(0),
        checksum,
        backupStatus: 'pending',
        description: 'Folder created in vault.',
      },
      include: { versions: true },
    })

    await recomputeStorageUsage(userId)
    sseHub.emit(userId, 'file_updated', { action: 'create_folder', id: folder.id })
    res.status(201).json({ item: formatFileRow(folder, user?.fullName ?? 'Owner') })
  } catch (err) {
    next(err)
  }
})

// POST /api/files/upload (Real multipart upload written to local StorageAdapter + SHA-256)
router.post('/upload', upload.array('files', 10), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const files = (req.files as Express.Multer.File[]) ?? []
    if (files.length === 0) {
      throw new AppError('No files were attached to the upload request.', 400)
    }

    const parentId =
      typeof req.body?.parentId === 'string' && req.body.parentId.trim()
        ? req.body.parentId.trim()
        : null

    if (parentId) {
      const parent = await prisma.fileRecord.findFirst({
        where: { id: parentId, userId, category: 'folder', isDeleted: false },
      })
      if (!parent) throw new AppError('Target folder not found.', 404)
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true, storageQuotaBytes: true },
    })
    if (!user) throw new AppError('User not found.', 404)

    const currentUsage = await prisma.storageUsage.findUnique({ where: { userId } })
    const incomingBytes = files.reduce((sum, f) => sum + f.size, 0)
    if (Number(currentUsage?.usedBytes ?? BigInt(0)) + incomingBytes > Number(user.storageQuotaBytes)) {
      throw new AppError('Upload exceeds your available storage quota.', 413, 'QUOTA_EXCEEDED')
    }

    const driveConfig = await prisma.connectedServiceConfig.findUnique({
      where: { userId_serviceId: { userId, serviceId: 'google_drive' } },
      select: { status: true, autoBackupEnabled: true },
    })
    const driveAutoEnabled =
      driveConfig?.status === 'connected' && Boolean(driveConfig.autoBackupEnabled)

    const createdItems = []
    for (const f of files) {
      const fileId = crypto.randomUUID()
      const safeName = sanitizeSegment(f.originalname)
      const category = inferCategory(f.originalname, f.mimetype)

      if (env.HAS_AWS_S3) {
        // Primary cloud storage: Amazon S3 (private bucket, versioned, multipart + SSE)
        const s3Res = await s3Storage.uploadObject({
          userId,
          fileId,
          filename: f.originalname,
          buffer: f.buffer,
          mimeType: f.mimetype || 'application/octet-stream',
        })
        const s3DoneAt = new Date()

        const record = await prisma.fileRecord.create({
          data: {
            id: fileId,
            userId,
            parentId,
            name: f.originalname.slice(0, 220),
            category,
            mimeType: f.mimetype || 'application/octet-stream',
            sizeBytes: BigInt(s3Res.sizeBytes),
            checksum: s3Res.checksum,
            storageKey: s3Res.key,
            storageProvider: 's3',
            s3Bucket: s3Res.bucket,
            s3ObjectKey: s3Res.key,
            s3VersionId: s3Res.versionId,
            s3BackupStatus: 'completed',
            s3BackupAt: s3DoneAt,
            dynamoSynced: false,
            backupStatus: 'backed_up',
            lastBackedUpAt: s3DoneAt,
            description: `Stored in Amazon S3 on ${s3DoneAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
          },
          include: { versions: true },
        })

        // Persist AWS metadata to DynamoDB (with safe reconciliation fallback if write fails)
        let dynamoSynced = false
        if (env.HAS_AWS_DYNAMODB) {
          try {
            await dynamoMetadata.putFileMetadata({
              userId,
              fileId: record.id,
              originalFilename: record.name,
              s3Bucket: s3Res.bucket,
              s3ObjectKey: s3Res.key,
              s3VersionId: s3Res.versionId,
              sizeBytes: s3Res.sizeBytes,
              mimeType: record.mimeType,
              checksum: s3Res.checksum,
              uploadTimestamp: record.createdAt.toISOString(),
              backupProvider: 'amazon_s3',
              backupStatus: 'completed',
              backupCompletedAt: s3DoneAt.toISOString(),
              driveBackupStatus: driveAutoEnabled ? 'pending' : null,
              isDeleted: false,
            })
            await dynamoMetadata.putBackupRecord({
              backupId: `s3-${record.id}`,
              userId,
              fileId: record.id,
              originalFilename: record.name,
              provider: 'amazon_s3',
              status: 'completed',
              s3Bucket: s3Res.bucket,
              s3ObjectKey: s3Res.key,
              s3VersionId: s3Res.versionId,
              sizeBytes: s3Res.sizeBytes,
              startedAt: record.createdAt.toISOString(),
              completedAt: s3DoneAt.toISOString(),
              idempotencyKey: `${record.id}:amazon_s3:${s3Res.checksum}`,
            })
            if (s3Res.versionId) {
              await dynamoMetadata.putVersionMetadata({
                userId,
                fileId: record.id,
                versionId: s3Res.versionId,
                filename: record.name,
                s3Bucket: s3Res.bucket,
                s3Key: s3Res.key,
                sizeBytes: s3Res.sizeBytes,
                contentType: record.mimeType,
                checksum: s3Res.checksum,
                createdAt: s3DoneAt.toISOString(),
                backupDestination: `s3://${s3Res.bucket}/${s3Res.key}`,
              })
            }
            await prisma.fileRecord.update({
              where: { id: record.id },
              data: { dynamoSynced: true },
            })
            dynamoSynced = true
          } catch (dynErr) {
            logger.warn(`DynamoDB metadata write deferred for S3 file ${record.id}`, dynErr)
            await createAndEmitNotification(userId, {
              title: 'DynamoDB sync queued for retry',
              message: `“${record.name}” was uploaded to Amazon S3 safely; metadata sync will retry automatically.`,
              type: 'warning',
              actionHref: '/app/backups',
              actionLabel: 'View status',
            })
          }
        }

        // Secondary backup: queue Google Drive ONLY if enabled (never invalidates S3 upload)
        let autoJob = null
        if (driveAutoEnabled) {
          autoJob = await enqueueAutoBackupJob({
            userId,
            fileId: record.id,
            originalFilename: record.name,
            checksum: record.checksum,
          })
        }

        sseHub.emit(userId, 'aws_backup_updated', {
          fileId: record.id,
          storageProvider: 's3',
          s3BackupStatus: 'completed',
          s3VersionId: s3Res.versionId,
          dynamoSynced,
        })

        createdItems.push(
          formatFileRow(
            {
              ...record,
              dynamoSynced,
              autoBackupJobs: autoJob ? [autoJob] : [],
            },
            user.fullName,
          ),
        )
        continue
      }

      // Local development fallback when AWS S3 is not yet configured
      const relativeKey = `users/${userId}/live/${fileId}-${safeName}`
      const stored = await storageAdapter.saveBuffer(relativeKey, f.buffer)

      const record = await prisma.fileRecord.create({
        data: {
          id: fileId,
          userId,
          parentId,
          name: f.originalname.slice(0, 220),
          category,
          mimeType: f.mimetype || 'application/octet-stream',
          sizeBytes: BigInt(stored.sizeBytes),
          checksum: stored.checksum,
          storageKey: stored.storageKey,
          storageProvider: 'local',
          s3BackupStatus: 'pending',
          backupStatus: 'pending',
          description: `Uploaded ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
        },
        include: { versions: true },
      })

      const autoJob = await enqueueAutoBackupJob({
        userId,
        fileId: record.id,
        originalFilename: record.name,
        checksum: record.checksum,
      })

      createdItems.push(
        formatFileRow(
          {
            ...record,
            backupStatus: autoJob.status === 'failed' ? 'failed' : record.backupStatus,
            autoBackupJobs: [autoJob],
          },
          user.fullName,
        ),
      )
    }

    await recomputeStorageUsage(userId)
    await createAndEmitNotification(userId, {
      title: createdItems.length === 1 ? 'File uploaded' : `${createdItems.length} files uploaded`,
      message: env.HAS_AWS_S3
        ? createdItems.length === 1
          ? `“${createdItems[0].name}” was uploaded to Amazon S3${driveAutoEnabled ? ' and queued for Google Drive backup' : ''}.`
          : `${createdItems.length} files were uploaded to Amazon S3${driveAutoEnabled ? ' and queued for Google Drive backup' : ''}.`
        : createdItems.length === 1
          ? `“${createdItems[0].name}” was saved locally and queued for automatic cloud backup.`
          : `${createdItems.length} files were stored locally and queued for automatic cloud backup.`,
      type: 'success',
      actionHref: '/app/files',
      actionLabel: 'View files',
    })
    sseHub.emit(userId, 'file_updated', { action: 'upload', count: createdItems.length })

    res.status(201).json({ items: createdItems })
  } catch (err) {
    next(err)
  }
})

// GET /api/files/:id/preview — Returns real UTF-8 text preview for text/code/markdown files
router.get('/:id/preview', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const file = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.id), userId },
    })
    if (!file || !file.storageKey || file.category === 'folder') {
      throw new AppError('File not found or not previewable.', 404)
    }

    const isText =
      file.mimeType.startsWith('text/') ||
      file.mimeType === 'application/json' ||
      /\.(txt|md|json|ts|tsx|js|jsx|css|html|csv|sql|py|yml|yaml|xml)$/i.test(file.name)

    if (!isText) {
      res.json({
        previewable: false,
        mimeType: file.mimeType,
        sizeBytes: Number(file.sizeBytes),
      })
      return
    }

    const buffer =
      file.storageProvider === 's3' && file.s3ObjectKey
        ? await s3Storage.getObjectBuffer(file.s3ObjectKey, file.s3VersionId)
        : await storageAdapter.readBuffer(file.storageKey)
    res.json({
      previewable: true,
      mimeType: file.mimeType,
      text: buffer.toString('utf8').slice(0, 12000),
      truncated: buffer.byteLength > 12000,
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/files/:id/presigned-url — Short-lived private S3 presigned URL (user ownership verified)
router.get('/:id/presigned-url', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const file = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.id), userId },
    })
    if (!file || file.category === 'folder') {
      throw new AppError('File not found.', 404)
    }
    if (file.storageProvider !== 's3' || !file.s3ObjectKey) {
      throw new AppError('Presigned URLs are only available for files stored in Amazon S3.', 400, 'NOT_IN_S3')
    }
    const versionId = typeof req.query.versionId === 'string' ? req.query.versionId : file.s3VersionId
    const signed = await s3Storage.getPresignedDownloadUrl({
      key: file.s3ObjectKey,
      filename: file.name,
      versionId,
    })
    res.json(signed)
  } catch (err) {
    next(err)
  }
})

// GET /api/files/:id/download — Streams actual file bytes from Amazon S3 or Local StorageAdapter
router.get('/:id/download', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const file = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.id), userId },
    })
    if (!file || (!file.storageKey && !file.s3ObjectKey) || file.category === 'folder') {
      throw new AppError('File not found or has no downloadable content.', 404)
    }

    const versionId = typeof req.query.versionId === 'string' ? req.query.versionId : file.s3VersionId
    const { stream, contentType } =
      file.storageProvider === 's3' && file.s3ObjectKey
        ? await s3Storage.getObjectStream(file.s3ObjectKey, versionId)
        : { stream: storageAdapter.getReadStream(file.storageKey!), contentType: file.mimeType }

    res.setHeader('Content-Type', contentType || file.mimeType || 'application/octet-stream')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(file.name)}"`,
    )
    stream.on('error', (err) => next(err))
    stream.pipe(res)
  } catch (err) {
    next(err)
  }
})

// PATCH /api/files/:id (rename / star / description)
router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const existing = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.id), userId },
    })
    if (!existing) throw new AppError('File not found.', 404)

    const patch = z
      .object({
        name: z.string().min(1).max(220).optional(),
        isStarred: z.boolean().optional(),
        description: z.string().max(600).optional(),
      })
      .parse(req.body)

    const updated = await prisma.fileRecord.update({
      where: { id: existing.id },
      data: {
        ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
        ...(patch.isStarred !== undefined ? { isStarred: patch.isStarred } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
      },
      include: { versions: { orderBy: { versionNumber: 'desc' } } },
    })

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } })
    sseHub.emit(userId, 'file_updated', { action: 'update', id: updated.id })
    res.json({ item: formatFileRow(updated, user?.fullName ?? 'Owner') })
  } catch (err) {
    next(err)
  }
})

// POST /api/files/:id/restore — Restore soft-deleted item from Trash
router.post('/:id/restore', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const existing = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.id), userId },
    })
    if (!existing) throw new AppError('Item not found.', 404)

    const updated = await prisma.fileRecord.update({
      where: { id: existing.id },
      data: { isDeleted: false, deletedAt: null },
      include: { versions: { orderBy: { versionNumber: 'desc' } } },
    })

    if (updated.storageProvider === 's3' && env.HAS_AWS_DYNAMODB) {
      try {
        await dynamoMetadata.markFileDeleted(userId, updated.id, false)
      } catch {
        // Non-fatal
      }
    }

    await recomputeStorageUsage(userId)
    sseHub.emit(userId, 'file_updated', { action: 'restore_trash', id: updated.id })
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } })
    res.json({ item: formatFileRow(updated, user?.fullName ?? 'Owner') })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/files/:id?permanent=true
router.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const permanent = req.query.permanent === 'true'
    const existing = await prisma.fileRecord.findFirst({
      where: { id: String(req.params.id), userId },
      include: { versions: true },
    })
    if (!existing) throw new AppError('Item not found.', 404)

    if (!permanent) {
      await prisma.fileRecord.update({
        where: { id: existing.id },
        data: { isDeleted: true, deletedAt: new Date() },
      })
      if (existing.storageProvider === 's3' && env.HAS_AWS_DYNAMODB) {
        try {
          await dynamoMetadata.markFileDeleted(userId, existing.id, true)
        } catch {
          // Non-fatal
        }
      }
      await recomputeStorageUsage(userId)
      sseHub.emit(userId, 'file_updated', { action: 'trash', id: existing.id })
      res.json({ ok: true, deleted: 'soft' })
      return
    }

    // Permanent delete removes live object from S3 (preserving versions if bucket versioning is on) or local disk
    if (existing.storageProvider === 's3' && existing.s3ObjectKey) {
      await s3Storage.deleteObject(existing.s3ObjectKey)
      if (env.HAS_AWS_DYNAMODB) {
        try {
          await dynamoMetadata.markFileDeleted(userId, existing.id, true)
        } catch {
          // Non-fatal
        }
      }
    } else if (existing.storageKey) {
      await storageAdapter.deleteObject(existing.storageKey)
    }
    for (const v of existing.versions) {
      await storageAdapter.deleteObject(v.storageKey)
    }
    await prisma.fileRecord.delete({ where: { id: existing.id } })
    await recomputeStorageUsage(userId)
    sseHub.emit(userId, 'file_updated', { action: 'delete_permanent', id: existing.id })
    res.json(serializeBigInt({ ok: true, deleted: 'permanent' }))
  } catch (err) {
    next(err)
  }
})

// POST /api/files/trash/empty
router.post('/trash/empty', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const trashed = await prisma.fileRecord.findMany({
      where: { userId, isDeleted: true },
      include: { versions: true },
    })

    for (const item of trashed) {
      if (item.storageProvider === 's3' && item.s3ObjectKey) {
        await s3Storage.deleteObject(item.s3ObjectKey)
      } else if (item.storageKey) {
        await storageAdapter.deleteObject(item.storageKey)
      }
      for (const v of item.versions) {
        await storageAdapter.deleteObject(v.storageKey)
      }
    }

    await prisma.fileRecord.deleteMany({ where: { userId, isDeleted: true } })
    await recomputeStorageUsage(userId)
    sseHub.emit(userId, 'file_updated', { action: 'empty_trash' })
    res.json({ ok: true, removedCount: trashed.length })
  } catch (err) {
    next(err)
  }
})

export default router
