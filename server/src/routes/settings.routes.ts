import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const settings = await prisma.userSettings.upsert({
      where: { userId: req.userId! },
      create: { userId: req.userId! },
      update: {},
    })
    res.json({ settings })
  } catch (err) {
    next(err)
  }
})

router.patch('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const patch = z
      .object({
        backupCompleted: z.boolean().optional(),
        backupFailed: z.boolean().optional(),
        weeklyDigest: z.boolean().optional(),
        storageThreshold: z.boolean().optional(),
        securityAlerts: z.boolean().optional(),
        compressionEnabled: z.boolean().optional(),
        deduplicationEnabled: z.boolean().optional(),
        retentionDays: z.coerce.number().int().min(7).max(365).optional(),
        versionLimit: z.coerce.number().int().min(1).max(100).optional(),
        autoTrashPurgeDays: z.coerce.number().int().min(7).max(90).optional(),
        theme: z.enum(['light', 'dark']).optional(),
      })
      .parse(req.body)

    const updated = await prisma.userSettings.upsert({
      where: { userId: req.userId! },
      create: { userId: req.userId!, ...patch },
      update: patch,
    })
    res.json({ settings: updated })
  } catch (err) {
    next(err)
  }
})

export default router
