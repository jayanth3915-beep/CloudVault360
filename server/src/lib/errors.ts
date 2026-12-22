import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import { logger } from './logger.js'

export class AppError extends Error {
  statusCode: number
  code?: string

  constructor(message: string, statusCode = 400, code?: string) {
    super(message)
    this.statusCode = statusCode
    this.code = code
  }
}

export function serializeBigInt<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (_key, value) => (typeof value === 'bigint' ? Number(value) : value)),
  ) as T
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code })
    return
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: err.issues[0]?.message ?? 'Invalid request payload',
      issues: err.issues,
    })
    return
  }

  // Handle Multer errors cleanly
  if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'Uploaded file exceeds the maximum allowed size.' })
    return
  }

  // Prisma known errors
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code: string }).code
    if (code === 'P2002') {
      res.status(409).json({ error: 'A record with this unique value already exists.' })
      return
    }
    if (code === 'P2025') {
      res.status(404).json({ error: 'Requested record was not found.' })
      return
    }
  }

  logger.error('Unhandled server error', err)
  res.status(500).json({ error: 'An unexpected server error occurred.' })
}
