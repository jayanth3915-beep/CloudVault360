import { prisma } from './prisma.js'
import { sseHub } from './sse.js'
import { serializeBigInt } from './errors.js'

export function inferCategory(fileName: string, mimeType = ''): string {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') return 'pdf'
  if (/\.(png|jpe?g|webp|gif|svg|heic|avif)$/.test(lower) || mimeType.startsWith('image/')) return 'image'
  if (/\.(xlsx?|csv|ods|numbers)$/.test(lower)) return 'spreadsheet'
  if (/\.(zip|tar|gz|7z|rar)$/.test(lower)) return 'archive'
  if (/\.(ts|tsx|js|jsx|json|py|go|rs|sql|html|css|yml|yaml|md|txt)$/.test(lower)) return 'code'
  if (/\.(mp3|m4a|wav|flac|ogg)$/.test(lower) || mimeType.startsWith('audio/')) return 'audio'
  return 'document'
}

export async function initializeNewUserRecords(userId: string): Promise<void> {
  await prisma.userSettings.upsert({
    where: { userId },
    create: { userId },
    update: {},
  })

  await prisma.storageUsage.upsert({
    where: { userId },
    create: { userId },
    update: {},
  })

  const serviceSeeds = [
    {
      serviceId: 'google_drive',
      name: 'Google Drive',
      provider: 'Google Workspace',
      description: 'Automatically backs up uploaded files to "CloudVault 360 Backups" in your Google Drive using OAuth 2.0.',
      scopes: ['Create & manage app-owned backup files (drive.file)', 'Account email'],
    },
    {
      serviceId: 'onedrive',
      name: 'Microsoft OneDrive',
      provider: 'Microsoft 365',
      description: 'Connector blueprint for backing up OneDrive documents and spreadsheets once Microsoft Graph OAuth is configured.',
      scopes: ['Read-only folder access', 'Delta change monitoring'],
    },
    {
      serviceId: 'github',
      name: 'GitHub',
      provider: 'GitHub Repositories',
      description: 'Connector blueprint for archiving repository releases and documentation bundles once a GitHub App is configured.',
      scopes: ['Repository metadata', 'Release tarball archive'],
    },
  ]

  for (const s of serviceSeeds) {
    await prisma.connectedServiceConfig.upsert({
      where: { userId_serviceId: { userId, serviceId: s.serviceId } },
      create: { userId, ...s, status: 'not_configured', autoBackupEnabled: false },
      update: {},
    })
  }
}

export async function recomputeStorageUsage(userId: string, options?: { emit?: boolean }) {
  const shouldEmit = options?.emit ?? true
  const allItems = await prisma.fileRecord.findMany({
    where: { userId },
    select: { category: true, sizeBytes: true, backupStatus: true, isDeleted: true },
  })

  let usedBytes = BigInt(0)
  let trashBytes = BigInt(0)
  let totalFiles = 0
  let totalFolders = 0
  let backedUpFiles = 0
  let pendingFiles = 0
  let failedFiles = 0

  for (const item of allItems) {
    if (item.isDeleted) {
      if (item.category !== 'folder') trashBytes += item.sizeBytes
      continue
    }
    if (item.category === 'folder') {
      totalFolders += 1
      continue
    }
    totalFiles += 1
    usedBytes += item.sizeBytes
    if (item.backupStatus === 'backed_up') backedUpFiles += 1
    else if (item.backupStatus === 'failed') failedFiles += 1
    else pendingFiles += 1
  }

  const updated = await prisma.storageUsage.upsert({
    where: { userId },
    create: {
      userId,
      usedBytes,
      trashBytes,
      totalFiles,
      totalFolders,
      backedUpFiles,
      pendingFiles,
      failedFiles,
    },
    update: {
      usedBytes,
      trashBytes,
      totalFiles,
      totalFolders,
      backedUpFiles,
      pendingFiles,
      failedFiles,
    },
  })

  const serialized = serializeBigInt(updated)
  if (shouldEmit) {
    sseHub.emit(userId, 'stats_updated', serialized)
  }
  return serialized
}

export async function createAndEmitNotification(
  userId: string,
  payload: {
    title: string
    message: string
    type: 'success' | 'warning' | 'error' | 'info'
    actionHref?: string
    actionLabel?: string
  },
) {
  const notif = await prisma.notification.create({
    data: {
      userId,
      title: payload.title,
      message: payload.message,
      type: payload.type,
      actionHref: payload.actionHref,
      actionLabel: payload.actionLabel,
    },
  })
  sseHub.emit(userId, 'notification_created', notif)
  return notif
}

export function publicUser(user: {
  id: string
  fullName: string
  email: string
  role: string
  workspaceName: string
  plan: string
  storageQuotaBytes: bigint
  emailVerified: boolean
  twoFactorEnabled: boolean
  avatarInitials: string
  createdAt: Date
}) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    workspaceName: user.workspaceName,
    plan: user.plan,
    storageQuotaBytes: Number(user.storageQuotaBytes),
    emailVerified: user.emailVerified,
    twoFactorEnabled: user.twoFactorEnabled,
    avatarInitials: user.avatarInitials,
    createdAt: user.createdAt.toISOString(),
  }
}
