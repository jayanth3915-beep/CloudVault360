import dotenv from 'dotenv'
import { z } from 'zod'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
// Resolve server/.env explicitly relative to this module (works for both src/ and dist/)
// regardless of the caller's working directory.
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  STORAGE_DIR: z.string().default('./storage'),
  MAX_FILE_SIZE_MB: z.coerce.number().int().positive().max(500).default(50),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_DRIVE_REDIRECT_URI: z
    .string()
    .optional()
    .default('http://localhost:4000/api/integrations/google-drive/callback'),
  TOKEN_ENCRYPTION_KEY: z.string().optional().default(''),
  // AWS primary infrastructure (use EC2 IAM Role in production; AWS CLI / default chain locally)
  // Never add AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY to frontend .env.local or source code.
  AWS_REGION: z.string().optional().default(''),
  AWS_S3_BUCKET: z.string().optional().default(''),
  AWS_S3_PREFIX: z.string().optional().default(''),
  AWS_S3_VERSIONING_ENABLED: z.enum(['true', 'false']).optional().default('true'),
  AWS_S3_SSE: z.enum(['AES256', 'aws:kms']).optional().default('AES256'),
  AWS_S3_KMS_KEY_ID: z.string().optional().default(''),
  AWS_DYNAMODB_TABLE: z.string().optional().default(''),
  AWS_PRESIGNED_URL_TTL_SEC: z.coerce.number().int().min(60).max(3600).optional().default(900),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Invalid server environment configuration:', parsed.error.flatten().fieldErrors)
  process.exit(1)
}

const hasAwsS3 = Boolean(parsed.data.AWS_REGION.trim() && parsed.data.AWS_S3_BUCKET.trim())
const hasAwsDynamo = Boolean(parsed.data.AWS_REGION.trim() && parsed.data.AWS_DYNAMODB_TABLE.trim())

export const env = {
  ...parsed.data,
  RESOLVED_STORAGE_DIR: path.resolve(process.cwd(), parsed.data.STORAGE_DIR),
  MAX_FILE_SIZE_BYTES: parsed.data.MAX_FILE_SIZE_MB * 1024 * 1024,
  HAS_GOOGLE_DRIVE_OAUTH: Boolean(
    parsed.data.GOOGLE_CLIENT_ID.trim() && parsed.data.GOOGLE_CLIENT_SECRET.trim(),
  ),
  HAS_AWS_S3: hasAwsS3,
  HAS_AWS_DYNAMODB: hasAwsDynamo,
  HAS_AWS_PRIMARY: hasAwsS3 && hasAwsDynamo,
  S3_VERSIONING_ENABLED: parsed.data.AWS_S3_VERSIONING_ENABLED === 'true',
}
