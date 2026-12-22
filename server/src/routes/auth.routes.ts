import { Router } from 'express'
import bcrypt from 'bcryptjs'
import rateLimit from 'express-rate-limit'
import { OAuth2Client } from 'google-auth-library'
import { z } from 'zod'
import { env } from '../config/env.js'
import { prisma } from '../lib/prisma.js'
import { AppError } from '../lib/errors.js'
import { createAndEmitNotification, initializeNewUserRecords, publicUser } from '../lib/vaultHelpers.js'
import { requireAuth, signAuthToken, type AuthenticatedRequest } from '../middleware/auth.js'

const router = Router()
const googleClient = env.GOOGLE_CLIENT_ID ? new OAuth2Client(env.GOOGLE_CLIENT_ID) : null

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
})

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  workspaceName: z.string().min(2).max(120).default('Personal Vault'),
  email: z.string().email().max(200),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[A-Za-z]/, 'Include at least one letter.')
    .regex(/\d/, 'Include at least one number.'),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

const googleSchema = z.object({
  credential: z.string().min(20),
})

const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  role: z.string().min(2).max(80).optional(),
  workspaceName: z.string().min(2).max(120).optional(),
  twoFactorEnabled: z.boolean().optional(),
})

function computeInitials(fullName: string): string {
  return (
    fullName
      .trim()
      .split(/\s+/)
      .map((p) => p[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'CV'
  )
}

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body)
    const email = data.email.trim().toLowerCase()
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_TAKEN')
    }

    const passwordHash = await bcrypt.hash(data.password, 12)
    const user = await prisma.user.create({
      data: {
        fullName: data.fullName.trim(),
        email,
        passwordHash,
        workspaceName: data.workspaceName.trim(),
        avatarInitials: computeInitials(data.fullName),
        emailVerified: true, // Email verification SMTP is not configured in local dev
      },
    })

    await initializeNewUserRecords(user.id)
    await createAndEmitNotification(user.id, {
      title: 'Welcome to CloudVault 360',
      message: `Your PostgreSQL-backed workspace “${user.workspaceName}” is ready for file uploads and backups.`,
      type: 'info',
      actionHref: '/app/files',
      actionLabel: 'Upload files',
    })

    const token = signAuthToken({ sub: user.id, email: user.email })
    res.status(201).json({ token, user: publicUser(user) })
  } catch (err) {
    next(err)
  }
})

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body)
    const email = data.email.trim().toLowerCase()
    const user = await prisma.user.findUnique({ where: { email } })
    if (!user || !user.passwordHash) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS')
    }

    const match = await bcrypt.compare(data.password, user.passwordHash)
    if (!match) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS')
    }

    const token = signAuthToken({ sub: user.id, email: user.email })
    res.json({ token, user: publicUser(user) })
  } catch (err) {
    next(err)
  }
})

router.post('/google', authLimiter, async (req, res, next) => {
  try {
    if (!googleClient || !env.GOOGLE_CLIENT_ID) {
      throw new AppError(
        'Server-side Google OAuth verification is not configured. Set GOOGLE_CLIENT_ID in server/.env.',
        503,
        'GOOGLE_NOT_CONFIGURED',
      )
    }
    const { credential } = googleSchema.parse(req.body)
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: env.GOOGLE_CLIENT_ID,
    })
    const payload = ticket.getPayload()
    if (!payload?.email || !payload.sub) {
      throw new AppError('Invalid Google identity token.', 401, 'INVALID_GOOGLE_TOKEN')
    }

    const email = payload.email.toLowerCase()
    let user = await prisma.user.findFirst({
      where: { OR: [{ googleSub: payload.sub }, { email }] },
    })

    if (!user) {
      const fullName = payload.name?.trim() || email.split('@')[0]
      user = await prisma.user.create({
        data: {
          fullName,
          email,
          googleSub: payload.sub,
          workspaceName: `${fullName.split(' ')[0]} Vault`,
          avatarInitials: computeInitials(fullName),
          emailVerified: Boolean(payload.email_verified ?? true),
        },
      })
      await initializeNewUserRecords(user.id)
    } else if (!user.googleSub) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { googleSub: payload.sub, emailVerified: true },
      })
    }

    const token = signAuthToken({ sub: user.id, email: user.email })
    res.json({ token, user: publicUser(user) })
  } catch (err) {
    next(err)
  }
})

router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body)
    // Honest disclosure: outbound SMTP email provider is not configured in local dev.
    res.status(200).json({
      message:
        'Password reset endpoint received your request, but outbound email delivery (SMTP/SES) is not configured in this development environment.',
      sentTo: email.trim().toLowerCase(),
      emailSent: false,
    })
  } catch (err) {
    next(err)
  }
})

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } })
    if (!user) throw new AppError('User account not found.', 404, 'USER_NOT_FOUND')
    res.json({ user: publicUser(user) })
  } catch (err) {
    next(err)
  }
})

router.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const patch = updateProfileSchema.parse(req.body)
    const updateData: Record<string, unknown> = { ...patch }
    if (patch.fullName) {
      updateData.fullName = patch.fullName.trim()
      updateData.avatarInitials = computeInitials(patch.fullName)
    }
    const updated = await prisma.user.update({
      where: { id: req.userId },
      data: updateData,
    })
    res.json({ user: publicUser(updated) })
  } catch (err) {
    next(err)
  }
})

export default router
