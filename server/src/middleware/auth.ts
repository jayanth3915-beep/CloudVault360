import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { AppError } from '../lib/errors.js'

export interface AuthTokenPayload {
  sub: string
  email: string
}

export interface AuthenticatedRequest extends Request {
  userId?: string
  userEmail?: string
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  })
}

export function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : queryToken

  if (!token) {
    next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'))
    return
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload
    req.userId = decoded.sub
    req.userEmail = decoded.email
    next()
  } catch {
    next(new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN'))
  }
}
