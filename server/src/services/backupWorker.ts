import { env } from '../config/env.js'
import { prisma } from '../lib/prisma.js'
import { logger } from '../lib/logger.js'
import { sseHub } from '../lib/sse.js'
import { createAndEmitNotification, recomputeStorageUsage } from '../lib/vaultHelpers.js'
import { storageAdapter } from '../storage/local.storage.js'
import { s3Storage } from '../storage/s3.storage.js'
import { dynamoMetadata } from './dynamo.service.js'
import {
  DRIVE_BACKUP_FOLDER_NAME,
  DriveBackupError,
  findOrCreateBackupFolder,
  getValidDriveAccessToken,
  listFilesInBackupFolder,
  uploadFileToDrive,
} from './googleDrive.service.js'

const POLL_INTERVAL_MS = 3000
const STALE_PROCESSING_MS = 2 * 60 * 1000
const BASE_BACKOFF_MS = 30_000
const MAX_BACKOFF_MS = 15 * 60_000

let timer: NodeJS.Timeout | null = null
let isRunning = false
let kickRequested = false

export function computeBackoffMs(retryCount: number): number {
  const attempt = Math.max(1, retryCount)
  return Math.min(BASE_BACKOFF_MS * 2 ** (attempt - 1), MAX_BACKOFF_MS)
}

export async function getAutoBackupSummary(userId: string) {
  const [
    totalUploadedFiles,
    s3Agg,
    dynamoUnsyncedCount,
    completedJobs,
    pendingCount,
    failedCount,
    latestCompleted,
    latestS3,
  ] = await Promise.all([
    prisma.fileRecord.count({
      where: { userId, isDeleted: false, category: { not: 'folder' } },
    }),
    prisma.fileRecord.aggregate({
      where: {
        userId,
        isDeleted: false,
        category: { not: 'folder' },
        storageProvider: 's3',
        s3BackupStatus: 'completed',
      },
      _count: { _all: true },
      _sum: { sizeBytes: true },
    }),
    prisma.fileRecord.count({
      where: {
        userId,
        storageProvider: 's3',
        s3BackupStatus: 'completed',
        dynamoSynced: false,
      },
    }),
    prisma.autoBackupJob.findMany({
      where: {
        userId,
        status: 'completed',
        cloudFileId: { not: null },
        file: { isDeleted: false },
      },
      select: { fileId: true, backupSizeBytes: true, file: { select: { sizeBytes: true } } },
    }),
    prisma.autoBackupJob.count({
      where: {
        userId,
        status: { in: ['pending', 'processing', 'retrying'] },
        file: { isDeleted: false },
      },
    }),
    prisma.autoBackupJob.count({
      where: { userId, status: 'failed', file: { isDeleted: false } },
    }),
    prisma.autoBackupJob.findFirst({
      where: {
        userId,
        status: 'completed',
        cloudFileId: { not: null },
        lastBackupAt: { not: null },
      },
      orderBy: { lastBackupAt: 'desc' },
      select: { lastBackupAt: true },
    }),
    prisma.fileRecord.findFirst({
      where: {
        userId,
        storageProvider: 's3',
        s3BackupStatus: 'completed',
        s3BackupAt: { not: null },
      },
      orderBy: { s3BackupAt: 'desc' },
      select: { s3BackupAt: true },
    }),
  ])

  const uniqueCompletedFiles = new Set<string>()
  let totalBackedUpBytes = 0
  for (const job of completedJobs) {
    if (uniqueCompletedFiles.has(job.fileId)) continue
    uniqueCompletedFiles.add(job.fileId)
    totalBackedUpBytes += Number(job.backupSizeBytes ?? job.file.sizeBytes)
  }

  const s3LastBackupAt = latestS3?.s3BackupAt?.toISOString() ?? null
  const driveLastBackupAt = latestCompleted?.lastBackupAt?.toISOString() ?? null
  const lastBackupAt =
    s3LastBackupAt && driveLastBackupAt
      ? s3LastBackupAt > driveLastBackupAt
        ? s3LastBackupAt
        : driveLastBackupAt
      : s3LastBackupAt ?? driveLastBackupAt

  return {
    totalUploadedFiles,
    s3FilesCount: s3Agg._count._all,
    s3UsedBytes: Number(s3Agg._sum.sizeBytes ?? BigInt(0)),
    dynamoUnsyncedCount,
    completedCount: uniqueCompletedFiles.size,
    pendingCount,
    failedCount,
    lastBackupAt,
    s3LastBackupAt,
    driveLastBackupAt,
    totalBackedUpBytes,
    awsConfigured: env.HAS_AWS_PRIMARY,
  }
}

async function emitDisconnectedNotificationOnce(userId: string, message: string) {
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000)
  const existing = await prisma.notification.findFirst({
    where: {
      userId,
      title: 'Google Drive backup unavailable',
      createdAt: { gte: tenMinutesAgo },
    },
  })
  if (existing) return
  await createAndEmitNotification(userId, {
    title: 'Google Drive backup unavailable',
    message,
    type: 'warning',
    actionHref: '/app/services',
    actionLabel: 'Connect Google Drive',
  })
}

export function formatAutoBackupJob(job: {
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
  file?: {
    name: string
    sizeBytes: bigint
    category: string
  }
}) {
  return {
    id: job.id,
    fileId: job.fileId,
    originalFilename: job.originalFilename ?? job.file?.name ?? undefined,
    fileName: job.file?.name ?? job.originalFilename ?? undefined,
    fileSizeBytes: job.file ? Number(job.file.sizeBytes) : undefined,
    fileCategory: job.file?.category,
    provider: job.provider,
    cloudFileId: job.cloudFileId,
    cloudFolderId: job.cloudFolderId,
    status: job.status,
    retryCount: job.retryCount,
    maxRetries: job.maxRetries,
    nextRunAt: job.nextRunAt.toISOString(),
    lastBackupAt: job.lastBackupAt?.toISOString() ?? null,
    backupSizeBytes: job.backupSizeBytes !== null ? Number(job.backupSizeBytes) : null,
    errorMessage: job.errorMessage,
    backupLocation: job.backupLocation,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  }
}

/**
 * Persistently enqueues an automatic Google Drive backup job after a file upload completes.
 * Uses idempotencyKey (`fileId:google_drive:checksum`) to avoid duplicate backup jobs.
 */
export async function enqueueAutoBackupJob(params: {
  userId: string
  fileId: string
  originalFilename?: string
  checksum: string
}) {
  const idempotencyKey = `${params.fileId}:google_drive:${params.checksum}`

  const existing = await prisma.autoBackupJob.findUnique({
    where: { idempotencyKey },
  })
  if (existing && (existing.status === 'completed' || existing.status === 'processing')) {
    return existing
  }

  const driveConfig = await prisma.connectedServiceConfig.findUnique({
    where: { userId_serviceId: { userId: params.userId, serviceId: 'google_drive' } },
  })

  const isConnected = driveConfig?.status === 'connected'
  const isAutoEnabled = Boolean(driveConfig?.autoBackupEnabled)

  if (!isConnected) {
    const errorMessage =
      'Google Drive is disconnected. Connect your Google Drive account to enable automatic cloud backups.'
    const job = await prisma.autoBackupJob.upsert({
      where: { idempotencyKey },
      create: {
        userId: params.userId,
        fileId: params.fileId,
        originalFilename: params.originalFilename ?? null,
        provider: 'google_drive',
        status: 'failed',
        retryCount: 0,
        errorMessage,
        backupLocation: DRIVE_BACKUP_FOLDER_NAME,
        idempotencyKey,
      },
      update: {
        originalFilename: params.originalFilename ?? undefined,
        status: 'failed',
        errorMessage,
      },
    })
    await prisma.fileRecord.update({
      where: { id: params.fileId },
      data: { backupStatus: 'failed' },
    })
    await emitDisconnectedNotificationOnce(params.userId, errorMessage)
    sseHub.emit(params.userId, 'auto_backup_updated', formatAutoBackupJob(job))
    sseHub.emit(params.userId, 'file_updated', { action: 'auto_backup_unavailable', id: params.fileId })
    return job
  }

  if (!isAutoEnabled) {
    const errorMessage =
      'Automatic Google Drive backup is paused in Connected Services. Enable auto-backup to queue this file.'
    const job = await prisma.autoBackupJob.upsert({
      where: { idempotencyKey },
      create: {
        userId: params.userId,
        fileId: params.fileId,
        originalFilename: params.originalFilename ?? null,
        provider: 'google_drive',
        status: 'failed',
        retryCount: 0,
        errorMessage,
        backupLocation: DRIVE_BACKUP_FOLDER_NAME,
        idempotencyKey,
      },
      update: {
        originalFilename: params.originalFilename ?? undefined,
        status: 'failed',
        errorMessage,
      },
    })
    await prisma.fileRecord.update({
      where: { id: params.fileId },
      data: { backupStatus: 'failed' },
    })
    sseHub.emit(params.userId, 'auto_backup_updated', formatAutoBackupJob(job))
    sseHub.emit(params.userId, 'file_updated', { action: 'auto_backup_paused', id: params.fileId })
    return job
  }

  const job = await prisma.autoBackupJob.upsert({
    where: { idempotencyKey },
    create: {
      userId: params.userId,
      fileId: params.fileId,
      originalFilename: params.originalFilename ?? null,
      provider: 'google_drive',
      cloudFolderId: driveConfig?.driveFolderId ?? null,
      status: 'pending',
      retryCount: 0,
      nextRunAt: new Date(),
      errorMessage: null,
      backupLocation: DRIVE_BACKUP_FOLDER_NAME,
      idempotencyKey,
    },
    update: {
      originalFilename: params.originalFilename ?? undefined,
      cloudFolderId: driveConfig?.driveFolderId ?? undefined,
      status: 'pending',
      nextRunAt: new Date(),
      errorMessage: null,
    },
  })

  await prisma.fileRecord.update({
    where: { id: params.fileId },
    data: { backupStatus: 'pending' },
  })

  sseHub.emit(params.userId, 'auto_backup_updated', formatAutoBackupJob(job))
  kickBackupWorker()
  return job
}

export function kickBackupWorker() {
  if (isRunning) {
    kickRequested = true
    return
  }
  setImmediate(() => {
    void processNextJobs()
  })
}

export async function recoverStaleProcessingJobs(): Promise<number> {
  const cutoff = new Date(Date.now() - STALE_PROCESSING_MS)
  const result = await prisma.autoBackupJob.updateMany({
    where: {
      status: 'processing',
      updatedAt: { lt: cutoff },
    },
    data: {
      status: 'pending',
      nextRunAt: new Date(),
    },
  })
  if (result.count > 0) {
    logger.warn(`Recovered ${result.count} interrupted auto-backup job(s) back to pending.`)
  }
  return result.count
}

async function processJobById(jobId: string): Promise<void> {
  // Atomically claim the job to prevent duplicate execution
  const claim = await prisma.autoBackupJob.updateMany({
    where: {
      id: jobId,
      status: { in: ['pending', 'retrying'] },
    },
    data: {
      status: 'processing',
      updatedAt: new Date(),
    },
  })
  if (claim.count === 0) return

  const job = await prisma.autoBackupJob.findUnique({
    where: { id: jobId },
    include: { file: true },
  })
  if (!job) return

  // Skip cleanly if file was deleted before backup ran
  if (!job.file || job.file.isDeleted || (!job.file.storageKey && !job.file.s3ObjectKey)) {
    const failedJob = await prisma.autoBackupJob.update({
      where: { id: job.id },
      data: {
        status: 'failed',
        errorMessage: 'Source file is unavailable or was moved to Trash before backup completed.',
      },
      include: { file: { select: { name: true, sizeBytes: true, category: true } } },
    })
    sseHub.emit(job.userId, 'auto_backup_updated', formatAutoBackupJob(failedJob))
    return
  }

  // Only flip legacy file-level backupStatus when S3 is not already the confirmed primary copy
  if (job.file.storageProvider !== 's3') {
    await prisma.fileRecord.update({
      where: { id: job.fileId },
      data: { backupStatus: 'syncing' },
    })
  }
  sseHub.emit(job.userId, 'auto_backup_updated', formatAutoBackupJob(job))
  sseHub.emit(job.userId, 'file_updated', { action: 'auto_backup_processing', id: job.fileId })

  try {
    // Re-check connection & auto-backup toggle at execution time
    const serviceConfig = await prisma.connectedServiceConfig.findUnique({
      where: { userId_serviceId: { userId: job.userId, serviceId: 'google_drive' } },
    })
    if (!serviceConfig || serviceConfig.status !== 'connected') {
      throw new DriveBackupError(
        'Google Drive is disconnected. Connect Google Drive to resume automatic backups.',
        false,
        'DRIVE_DISCONNECTED',
      )
    }
    if (!serviceConfig.autoBackupEnabled) {
      throw new DriveBackupError(
        'Automatic Google Drive backup is disabled in Connected Services.',
        false,
        'AUTO_BACKUP_DISABLED',
      )
    }

    const { accessToken, driveFolderId, serviceConfigId } = await getValidDriveAccessToken(job.userId)
    // Read bytes from Amazon S3 primary storage when stored in S3, otherwise local adapter
    const buffer =
      job.file.storageProvider === 's3' && job.file.s3ObjectKey
        ? await s3Storage.getObjectBuffer(job.file.s3ObjectKey, job.file.s3VersionId)
        : await storageAdapter.readBuffer(job.file.storageKey!)

    const folderId = await findOrCreateBackupFolder(accessToken, driveFolderId)
    if (folderId !== driveFolderId) {
      await prisma.connectedServiceConfig.update({
        where: { id: serviceConfigId },
        data: { driveFolderId: folderId },
      })
    }

    const uploaded = await uploadFileToDrive({
      accessToken,
      folderId,
      fileName: job.file.name,
      mimeType: job.file.mimeType,
      buffer,
      existingDriveFileId: job.cloudFileId,
    })

    const completedAt = new Date()
    const completedJob = await prisma.autoBackupJob.update({
      where: { id: job.id },
      data: {
        originalFilename: job.file.name,
        status: 'completed',
        cloudFileId: uploaded.id,
        cloudFolderId: uploaded.folderId,
        backupSizeBytes: BigInt(uploaded.sizeBytes),
        lastBackupAt: completedAt,
        errorMessage: null,
        backupLocation: DRIVE_BACKUP_FOLDER_NAME,
      },
      include: { file: { select: { name: true, sizeBytes: true, category: true } } },
    })

    await prisma.fileRecord.update({
      where: { id: job.fileId },
      data: {
        backupStatus: 'backed_up',
        lastBackedUpAt: completedAt,
      },
    })

    await prisma.connectedServiceConfig.update({
      where: { id: serviceConfigId },
      data: { lastSyncAt: completedAt },
    })

    // Mirror secondary Google Drive backup outcome to DynamoDB when configured
    if (env.HAS_AWS_DYNAMODB) {
      try {
        await dynamoMetadata.updateFileDriveBackupStatus({
          userId: job.userId,
          fileId: job.fileId,
          driveBackupStatus: 'completed',
          driveFileId: uploaded.id,
          driveBackupAt: completedAt.toISOString(),
        })
        await dynamoMetadata.putBackupRecord({
          backupId: `drive-${job.id}-${Date.now()}`,
          userId: job.userId,
          fileId: job.fileId,
          originalFilename: job.file.name,
          provider: 'google_drive',
          status: 'completed',
          cloudFileId: uploaded.id,
          sizeBytes: uploaded.sizeBytes,
          startedAt: job.createdAt.toISOString(),
          completedAt: completedAt.toISOString(),
          idempotencyKey: job.idempotencyKey,
        })
      } catch (dynErr) {
        logger.warn('Failed to mirror Google Drive backup metadata to DynamoDB', dynErr)
      }
    }

    await recomputeStorageUsage(job.userId)
    await createAndEmitNotification(job.userId, {
      title: 'Backed up to Google Drive',
      message: `“${job.file.name}” was saved to ${DRIVE_BACKUP_FOLDER_NAME}.`,
      type: 'success',
      actionHref: '/app/backups',
      actionLabel: 'View queue',
    })

    sseHub.emit(job.userId, 'auto_backup_updated', formatAutoBackupJob(completedJob))
    sseHub.emit(job.userId, 'file_updated', { action: 'auto_backup_completed', id: job.fileId })
  } catch (err) {
    const isDriveErr = err instanceof DriveBackupError
    const retryable = isDriveErr ? err.retryable : true
    const message = err instanceof Error ? err.message : 'Unexpected backup error.'
    const nextRetryCount = job.retryCount + 1
    const shouldRetry = retryable && nextRetryCount < job.maxRetries

    const updatedJob = await prisma.autoBackupJob.update({
      where: { id: job.id },
      data: shouldRetry
        ? {
            status: 'retrying',
            retryCount: nextRetryCount,
            nextRunAt: new Date(Date.now() + computeBackoffMs(nextRetryCount)),
            errorMessage: message,
          }
        : {
            status: 'failed',
            retryCount: nextRetryCount,
            errorMessage: message,
          },
      include: { file: { select: { name: true, sizeBytes: true, category: true } } },
    })

    // Secondary Google Drive failure must NEVER invalidate a successful primary S3 upload
    if (job.file.storageProvider !== 's3') {
      await prisma.fileRecord.update({
        where: { id: job.fileId },
        data: { backupStatus: shouldRetry ? 'pending' : 'failed' },
      })
    } else if (env.HAS_AWS_DYNAMODB && !shouldRetry) {
      try {
        await dynamoMetadata.updateFileDriveBackupStatus({
          userId: job.userId,
          fileId: job.fileId,
          driveBackupStatus: 'failed',
          driveFileId: job.cloudFileId,
          driveBackupAt: null,
        })
      } catch {
        // Best-effort DynamoDB update
      }
    }

    await recomputeStorageUsage(job.userId)

    if (!shouldRetry) {
      await createAndEmitNotification(job.userId, {
        title: 'Automatic backup failed',
        message: `“${job.file.name}”: ${message}`,
        type: 'error',
        actionHref: '/app/backups',
        actionLabel: 'Retry backup',
      })
    }

    sseHub.emit(job.userId, 'auto_backup_updated', formatAutoBackupJob(updatedJob))
    sseHub.emit(job.userId, 'file_updated', {
      action: shouldRetry ? 'auto_backup_retrying' : 'auto_backup_failed',
      id: job.fileId,
    })
  }
}

export async function processNextJobs(): Promise<void> {
  if (isRunning) {
    kickRequested = true
    return
  }

  isRunning = true
  try {
    do {
      kickRequested = false
      const dueJobs = await prisma.autoBackupJob.findMany({
        where: {
          status: { in: ['pending', 'retrying'] },
          nextRunAt: { lte: new Date() },
        },
        orderBy: { createdAt: 'asc' },
        take: 10,
        select: { id: true },
      })

      for (const j of dueJobs) {
        await processJobById(j.id)
      }
      if (env.HAS_AWS_DYNAMODB) {
        await reconcilePendingDynamoSyncs()
      }
    } while (kickRequested)
  } catch (err) {
    logger.error('Auto-backup worker tick failed', err)
  } finally {
    isRunning = false
  }
}

export async function startBackupWorker(): Promise<void> {
  if (timer) return
  try {
    await recoverStaleProcessingJobs()
  } catch (err) {
    logger.warn('Could not recover stale backup jobs on startup (database may be offline).', err)
  }

  timer = setInterval(() => {
    void processNextJobs()
  }, POLL_INTERVAL_MS)
  timer.unref?.()

  logger.info('Automatic Google Drive backup worker started.')
  kickBackupWorker()
}

export function stopBackupWorker(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
    logger.info('Automatic Google Drive backup worker stopped.')
  }
}

/**
 * Safely reconciles local FileRecords against actual files present in the user's
 * Google Drive "CloudVault 360 Backups" folder.
 * Only marks a file Completed when an exact filename + size match is confirmed on Google Drive.
 * Never fabricates timestamps or backup status for unmatched files.
 */
export async function reconcileUserDriveBackups(userId: string) {
  const { accessToken, driveFolderId, serviceConfigId } = await getValidDriveAccessToken(userId)
  const folderId = await findOrCreateBackupFolder(accessToken, driveFolderId)
  if (folderId !== driveFolderId) {
    await prisma.connectedServiceConfig.update({
      where: { id: serviceConfigId },
      data: { driveFolderId: folderId },
    })
  }

  const driveFiles = await listFilesInBackupFolder(accessToken, folderId)
  const localFiles = await prisma.fileRecord.findMany({
    where: { userId, isDeleted: false, category: { not: 'folder' } },
    include: { autoBackupJobs: { orderBy: { updatedAt: 'desc' }, take: 1 } },
  })

  // Key by exact filename + byte size to prevent ambiguous mismatches
  const driveByKey = new Map<string, (typeof driveFiles)[number]>()
  for (const df of driveFiles) {
    driveByKey.set(`${df.name}::${df.sizeBytes}`, df)
  }

  let matchedCount = 0
  let unmatchedCount = 0

  for (const lf of localFiles) {
    const match = driveByKey.get(`${lf.name}::${Number(lf.sizeBytes)}`)
    if (!match) {
      unmatchedCount += 1
      continue
    }

    const idempotencyKey = `${lf.id}:google_drive:${lf.checksum}`
    const confirmedAt = match.modifiedTime ? new Date(match.modifiedTime) : new Date()

    await prisma.autoBackupJob.upsert({
      where: { idempotencyKey },
      create: {
        userId,
        fileId: lf.id,
        originalFilename: lf.name,
        provider: 'google_drive',
        cloudFileId: match.id,
        cloudFolderId: match.folderId,
        status: 'completed',
        retryCount: 0,
        lastBackupAt: confirmedAt,
        backupSizeBytes: BigInt(match.sizeBytes),
        errorMessage: null,
        backupLocation: DRIVE_BACKUP_FOLDER_NAME,
        idempotencyKey,
      },
      update: {
        originalFilename: lf.name,
        cloudFileId: match.id,
        cloudFolderId: match.folderId,
        status: 'completed',
        lastBackupAt: confirmedAt,
        backupSizeBytes: BigInt(match.sizeBytes),
        errorMessage: null,
        backupLocation: DRIVE_BACKUP_FOLDER_NAME,
      },
    })

    await prisma.fileRecord.update({
      where: { id: lf.id },
      data: { backupStatus: 'backed_up', lastBackedUpAt: confirmedAt },
    })

    matchedCount += 1
  }

  sseHub.emit(userId, 'auto_backup_updated', { action: 'reconcile', matchedCount })
  sseHub.emit(userId, 'file_updated', { action: 'reconcile', matchedCount })

  const summary = await getAutoBackupSummary(userId)
  return {
    folderId,
    driveFilesFound: driveFiles.length,
    matchedCount,
    unmatchedCount,
    summary,
  }
}

/**
 * Reconciles any S3-uploaded files whose DynamoDB metadata write failed temporarily.
 * Ensures no file stored in S3 is ever silently orphaned from DynamoDB records.
 */
export async function reconcilePendingDynamoSyncs(userId?: string): Promise<{
  syncedCount: number
  failedCount: number
}> {
  if (!env.HAS_AWS_DYNAMODB) {
    return { syncedCount: 0, failedCount: 0 }
  }

  const pending = await prisma.fileRecord.findMany({
    where: {
      ...(userId ? { userId } : {}),
      storageProvider: 's3',
      s3BackupStatus: 'completed',
      dynamoSynced: false,
    },
    include: {
      autoBackupJobs: { orderBy: { updatedAt: 'desc' }, take: 1 },
    },
    take: 25,
  })

  let syncedCount = 0
  let failedCount = 0

  for (const f of pending) {
    if (!f.s3Bucket || !f.s3ObjectKey) continue
    try {
      const latestDrive = f.autoBackupJobs[0]
      await dynamoMetadata.putFileMetadata({
        userId: f.userId,
        fileId: f.id,
        originalFilename: f.name,
        s3Bucket: f.s3Bucket,
        s3ObjectKey: f.s3ObjectKey,
        s3VersionId: f.s3VersionId,
        sizeBytes: Number(f.sizeBytes),
        mimeType: f.mimeType,
        checksum: f.checksum,
        uploadTimestamp: f.createdAt.toISOString(),
        backupProvider: 'amazon_s3',
        backupStatus: 'completed',
        backupCompletedAt: (f.s3BackupAt ?? f.createdAt).toISOString(),
        driveBackupStatus: latestDrive?.status ?? null,
        driveFileId: latestDrive?.cloudFileId ?? null,
        driveBackupAt: latestDrive?.lastBackupAt?.toISOString() ?? null,
        isDeleted: f.isDeleted,
      })

      await dynamoMetadata.putBackupRecord({
        backupId: `s3-${f.id}`,
        userId: f.userId,
        fileId: f.id,
        originalFilename: f.name,
        provider: 'amazon_s3',
        status: 'completed',
        s3Bucket: f.s3Bucket,
        s3ObjectKey: f.s3ObjectKey,
        s3VersionId: f.s3VersionId,
        sizeBytes: Number(f.sizeBytes),
        startedAt: f.createdAt.toISOString(),
        completedAt: (f.s3BackupAt ?? f.createdAt).toISOString(),
        idempotencyKey: `${f.id}:amazon_s3:${f.checksum}`,
      })

      await prisma.fileRecord.update({
        where: { id: f.id },
        data: { dynamoSynced: true },
      })
      syncedCount += 1
    } catch (err) {
      failedCount += 1
      logger.warn(`DynamoDB reconciliation failed for file ${f.id}`, err)
    }
  }

  return { syncedCount, failedCount }
}
