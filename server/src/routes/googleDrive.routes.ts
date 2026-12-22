import { Router } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { encryptSecret } from '../lib/crypto.js'
import { prisma } from '../lib/prisma.js'
import { AppError } from '../lib/errors.js'
import { logger } from '../lib/logger.js'
import { createAndEmitNotification } from '../lib/vaultHelpers.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import {
  DRIVE_BACKUP_FOLDER_NAME,
  DRIVE_SCOPES,
  buildDriveAuthUrl,
  exchangeDriveCode,
  findOrCreateBackupFolder,
  revokeDriveToken,
} from '../services/googleDrive.service.js'
import { getAutoBackupSummary } from '../services/backupWorker.js'

const router = Router()

interface DriveStatePayload {
  sub: string
  purpose: 'drive_oauth'
}

function getPrimaryClientOrigin(): string {
  return env.CLIENT_ORIGIN.split(',')[0].trim() || 'http://localhost:5173'
}

// GET /api/integrations/google-drive/status
router.get('/status', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const [config, summary] = await Promise.all([
      prisma.connectedServiceConfig.findUnique({
        where: { userId_serviceId: { userId, serviceId: 'google_drive' } },
        select: {
          status: true,
          accountLabel: true,
          lastSyncAt: true,
          autoBackupEnabled: true,
          driveFolderId: true,
        },
      }),
      getAutoBackupSummary(userId),
    ])

    res.json({
      configured: env.HAS_GOOGLE_DRIVE_OAUTH,
      connected: config?.status === 'connected',
      status: config?.status ?? 'not_configured',
      accountLabel: config?.accountLabel ?? null,
      folderName: DRIVE_BACKUP_FOLDER_NAME,
      hasFolder: Boolean(config?.driveFolderId),
      lastSyncAt: config?.lastSyncAt?.toISOString() ?? null,
      autoBackupEnabled: config?.autoBackupEnabled ?? false,
      summary,
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/integrations/google-drive/auth-url
router.get('/auth-url', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!env.HAS_GOOGLE_DRIVE_OAUTH) {
      throw new AppError(
        'Google Drive OAuth is not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.',
        503,
        'GOOGLE_DRIVE_NOT_CONFIGURED',
      )
    }
    const state = jwt.sign(
      { sub: req.userId!, purpose: 'drive_oauth' } satisfies DriveStatePayload,
      env.JWT_SECRET,
      { expiresIn: '10m' },
    )
    res.json({ url: buildDriveAuthUrl(state) })
  } catch (err) {
    next(err)
  }
})

// GET /api/integrations/google-drive/callback (Google OAuth redirect target)
router.get('/callback', async (req, res) => {
  const origin = getPrimaryClientOrigin()
  const errorParam = typeof req.query.error === 'string' ? req.query.error : null
  if (errorParam) {
    res.redirect(`${origin}/app/services?drive=error&reason=${encodeURIComponent(errorParam)}`)
    return
  }

  const code = typeof req.query.code === 'string' ? req.query.code : null
  const state = typeof req.query.state === 'string' ? req.query.state : null
  if (!code || !state) {
    res.redirect(`${origin}/app/services?drive=error&reason=missing_params`)
    return
  }

  try {
    const decoded = jwt.verify(state, env.JWT_SECRET) as DriveStatePayload
    if (decoded.purpose !== 'drive_oauth' || !decoded.sub) {
      throw new Error('Invalid OAuth state')
    }

    const userId = decoded.sub
    const tokens = await exchangeDriveCode(code)

    const existing = await prisma.connectedServiceConfig.findUnique({
      where: { userId_serviceId: { userId, serviceId: 'google_drive' } },
      select: { encryptedRefreshToken: true, driveFolderId: true },
    })

    const encryptedAccessToken = encryptSecret(tokens.accessToken)
    const encryptedRefreshToken = tokens.refreshToken
      ? encryptSecret(tokens.refreshToken)
      : existing?.encryptedRefreshToken ?? null

    let folderId: string | null = existing?.driveFolderId ?? null
    try {
      folderId = await findOrCreateBackupFolder(tokens.accessToken, folderId)
    } catch (folderErr) {
      logger.warn('Could not eagerly create Google Drive backup folder during callback', folderErr)
    }

    await prisma.connectedServiceConfig.upsert({
      where: { userId_serviceId: { userId, serviceId: 'google_drive' } },
      create: {
        userId,
        serviceId: 'google_drive',
        name: 'Google Drive',
        provider: 'Google Workspace',
        description: `Automatically backs up uploaded files to "${DRIVE_BACKUP_FOLDER_NAME}" in your Google Drive.`,
        status: 'connected',
        accountLabel: tokens.accountEmail,
        encryptedAccessToken,
        encryptedRefreshToken,
        tokenExpiresAt: tokens.expiresAt,
        driveFolderId: folderId,
        autoBackupEnabled: true,
        scopes: DRIVE_SCOPES,
      },
      update: {
        description: `Automatically backs up uploaded files to "${DRIVE_BACKUP_FOLDER_NAME}" in your Google Drive.`,
        status: 'connected',
        accountLabel: tokens.accountEmail,
        encryptedAccessToken,
        encryptedRefreshToken,
        tokenExpiresAt: tokens.expiresAt,
        driveFolderId: folderId,
        autoBackupEnabled: true,
        scopes: DRIVE_SCOPES,
      },
    })

    await createAndEmitNotification(userId, {
      title: 'Google Drive connected',
      message: `Connected ${tokens.accountEmail}. Automatic backups will be saved to “${DRIVE_BACKUP_FOLDER_NAME}”.`,
      type: 'success',
      actionHref: '/app/services',
      actionLabel: 'Manage service',
    })

    res.redirect(`${origin}/app/services?drive=connected`)
  } catch (err) {
    logger.error('Google Drive OAuth callback failed', err)
    const reason = err instanceof Error ? err.message : 'oauth_failed'
    res.redirect(`${origin}/app/services?drive=error&reason=${encodeURIComponent(reason.slice(0, 140))}`)
  }
})

// POST /api/integrations/google-drive/disconnect
router.post('/disconnect', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const existing = await prisma.connectedServiceConfig.findUnique({
      where: { userId_serviceId: { userId, serviceId: 'google_drive' } },
    })

    if (existing) {
      await revokeDriveToken(existing.encryptedRefreshToken ?? existing.encryptedAccessToken)
      await prisma.connectedServiceConfig.update({
        where: { id: existing.id },
        data: {
          status: 'disconnected',
          encryptedAccessToken: null,
          encryptedRefreshToken: null,
          tokenExpiresAt: null,
          driveFolderId: null,
          autoBackupEnabled: false,
        },
      })
    }

    await createAndEmitNotification(userId, {
      title: 'Google Drive disconnected',
      message: 'Automatic cloud backups are paused until you reconnect Google Drive.',
      type: 'info',
      actionHref: '/app/services',
      actionLabel: 'Reconnect',
    })

    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

export default router
