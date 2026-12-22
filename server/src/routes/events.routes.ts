import crypto from 'node:crypto'
import { Router } from 'express'
import { sseHub } from '../lib/sse.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'

const router = Router()

// GET /api/events/stream?token=... — Authenticated Server-Sent Events stream
router.get('/stream', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!
  const clientId = crypto.randomUUID()

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()

  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, timestamp: new Date().toISOString() })}\n\n`)

  const cleanup = sseHub.addClient(userId, clientId, res)
  req.on('close', cleanup)
  req.on('error', cleanup)
})

export default router
