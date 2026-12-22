import { Router } from 'express'
import { prisma } from '../lib/prisma.js'
import { AppError } from '../lib/errors.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
      take: 60,
    })
    res.json({
      notifications: notifications.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
        read: n.read,
        actionHref: n.actionHref ?? undefined,
        actionLabel: n.actionLabel ?? undefined,
        createdAt: n.createdAt.toISOString(),
      })),
    })
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/read', async (req: AuthenticatedRequest, res, next) => {
  try {
    const existing = await prisma.notification.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    })
    if (!existing) throw new AppError('Notification not found.', 404)
    await prisma.notification.update({
      where: { id: existing.id },
      data: { read: true },
    })
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

router.patch('/read-all', async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.userId!, read: false },
      data: { read: true },
    })
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

router.delete('/read', async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.notification.deleteMany({
      where: { userId: req.userId!, read: true },
    })
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

export default router
