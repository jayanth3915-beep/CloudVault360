import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { AppError } from '../lib/errors.js'
import { initializeNewUserRecords } from '../lib/vaultHelpers.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    let services = await prisma.connectedServiceConfig.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
    })
    if (services.length === 0) {
      await initializeNewUserRecords(userId)
      services = await prisma.connectedServiceConfig.findMany({
        where: { userId },
        orderBy: { name: 'asc' },
      })
    }

    res.json({
      services: services.map((s) => ({
        id: s.serviceId,
        name: s.name,
        provider: s.provider,
        description: s.description,
        status: s.status,
        accountLabel: s.accountLabel,
        lastSyncAt: s.lastSyncAt?.toISOString() ?? null,
        syncedFilesCount: 0,
        autoBackupEnabled: s.autoBackupEnabled,
        scopes: Array.isArray(s.scopes) ? s.scopes : [],
      })),
    })
  } catch (err) {
    next(err)
  }
})

router.patch('/:serviceId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.userId!
    const existing = await prisma.connectedServiceConfig.findUnique({
      where: { userId_serviceId: { userId, serviceId: String(req.params.serviceId) } },
    })
    if (!existing) throw new AppError('Service configuration not found.', 404)

    const patch = z
      .object({
        autoBackupEnabled: z.boolean().optional(),
      })
      .parse(req.body)

    const updated = await prisma.connectedServiceConfig.update({
      where: { id: existing.id },
      data: patch,
    })

    res.json({
      service: {
        id: updated.serviceId,
        name: updated.name,
        provider: updated.provider,
        description: updated.description,
        status: updated.status,
        accountLabel: updated.accountLabel,
        lastSyncAt: updated.lastSyncAt?.toISOString() ?? null,
        syncedFilesCount: 0,
        autoBackupEnabled: updated.autoBackupEnabled,
        scopes: Array.isArray(updated.scopes) ? updated.scopes : [],
      },
    })
  } catch (err) {
    next(err)
  }
})

export default router
