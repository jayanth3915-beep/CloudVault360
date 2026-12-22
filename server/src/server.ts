import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { env } from './config/env.js'
import { prisma } from './lib/prisma.js'
import { logger } from './lib/logger.js'
import { errorHandler } from './lib/errors.js'
import { LocalStorageAdapter, storageAdapter } from './storage/local.storage.js'

import authRoutes from './routes/auth.routes.js'
import filesRoutes from './routes/files.routes.js'
import backupsRoutes from './routes/backups.routes.js'
import recoveryRoutes from './routes/recovery.routes.js'
import analyticsRoutes from './routes/analytics.routes.js'
import notificationsRoutes from './routes/notifications.routes.js'
import settingsRoutes from './routes/settings.routes.js'
import servicesRoutes from './routes/services.routes.js'
import eventsRoutes from './routes/events.routes.js'
import googleDriveRoutes from './routes/googleDrive.routes.js'
import awsRoutes from './routes/aws.routes.js'
import { startBackupWorker, stopBackupWorker } from './services/backupWorker.js'

const app = express()

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(
  cors({
    origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
)
app.use(express.json({ limit: '2mb' }))
app.use(express.urlencoded({ extended: true }))

// Lightweight request logging
app.use((req, _res, next) => {
  logger.info(`${req.method} ${req.path}`)
  next()
})

// Health check with live PostgreSQL ping
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({
      status: 'ok',
      database: 'connected',
      storage: env.HAS_AWS_S3 ? 'amazon_s3' : 'local_adapter',
      aws: {
        s3Configured: env.HAS_AWS_S3,
        dynamoConfigured: env.HAS_AWS_DYNAMODB,
      },
      timestamp: new Date().toISOString(),
    })
  } catch (err) {
    logger.error('Database health check failed', err)
    res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      storage: 'local_adapter',
      timestamp: new Date().toISOString(),
    })
  }
})

// API Routes
app.use('/api/auth', authRoutes)
app.use('/api/files', filesRoutes)
app.use('/api/backups', backupsRoutes)
app.use('/api/recovery', recoveryRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/notifications', notificationsRoutes)
app.use('/api/settings', settingsRoutes)
app.use('/api/services', servicesRoutes)
app.use('/api/integrations/google-drive', googleDriveRoutes)
app.use('/api/aws', awsRoutes)
app.use('/api/events', eventsRoutes)

app.use((_req, res) => {
  res.status(404).json({ error: 'API route not found.' })
})

app.use(errorHandler)

async function bootstrap() {
  if (storageAdapter instanceof LocalStorageAdapter) {
    await storageAdapter.ensureRoot()
  }

  const server = app.listen(env.PORT, () => {
    logger.info(`CloudVault 360 API listening on http://localhost:${env.PORT}`)
    logger.info(`Primary storage: ${env.HAS_AWS_S3 ? 'Amazon S3' : 'Local Storage Adapter'}`)
    logger.info(`DynamoDB metadata configured: ${env.HAS_AWS_DYNAMODB}`)
    logger.info(`Google Drive OAuth configured: ${env.HAS_GOOGLE_DRIVE_OAUTH}`)
    void startBackupWorker()
  })

  const shutdown = async () => {
    logger.info('Shutting down CloudVault 360 API...')
    stopBackupWorker()
    server.close(async () => {
      await prisma.$disconnect()
      process.exit(0)
    })
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

bootstrap().catch((err) => {
  logger.error('Failed to start backend server', err)
  process.exit(1)
})
