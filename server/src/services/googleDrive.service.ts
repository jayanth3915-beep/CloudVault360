import { OAuth2Client } from 'google-auth-library'
import { env } from '../config/env.js'
import { decryptSecret, encryptSecret } from '../lib/crypto.js'
import { prisma } from '../lib/prisma.js'
import { AppError } from '../lib/errors.js'

export const DRIVE_BACKUP_FOLDER_NAME = 'CloudVault 360 Backups'
export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'openid',
  'email',
]

export class DriveBackupError extends Error {
  retryable: boolean
  code: string

  constructor(message: string, retryable = true, code = 'DRIVE_ERROR') {
    super(message)
    this.retryable = retryable
    this.code = code
  }
}

export function createDriveOAuthClient(): OAuth2Client {
  if (!env.HAS_GOOGLE_DRIVE_OAUTH) {
    throw new AppError(
      'Google Drive OAuth is not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.',
      503,
      'GOOGLE_DRIVE_NOT_CONFIGURED',
    )
  }
  return new OAuth2Client(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_DRIVE_REDIRECT_URI,
  )
}

export function buildDriveAuthUrl(stateToken: string): string {
  const client = createDriveOAuthClient()
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: DRIVE_SCOPES,
    state: stateToken,
    include_granted_scopes: true,
  })
}

export async function exchangeDriveCode(code: string) {
  const client = createDriveOAuthClient()
  const { tokens } = await client.getToken(code)
  if (!tokens.access_token) {
    throw new AppError('Google did not return an access token.', 400, 'OAUTH_TOKEN_MISSING')
  }

  let accountEmail = 'Google Drive Account'
  try {
    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    })
    if (infoRes.ok) {
      const info = (await infoRes.json()) as { email?: string }
      if (info.email) accountEmail = info.email
    }
  } catch {
    // Non-fatal; keep fallback label
  }

  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token ?? null,
    expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : new Date(Date.now() + 55 * 60 * 1000),
    accountEmail,
  }
}

/**
 * Returns a valid Google Drive access token for a user, automatically refreshing
 * using the stored encrypted refresh token when expired or close to expiring.
 */
export async function getValidDriveAccessToken(userId: string): Promise<{
  accessToken: string
  driveFolderId: string | null
  serviceConfigId: string
}> {
  const config = await prisma.connectedServiceConfig.findUnique({
    where: { userId_serviceId: { userId, serviceId: 'google_drive' } },
  })

  if (!config || config.status !== 'connected' || (!config.encryptedAccessToken && !config.encryptedRefreshToken)) {
    throw new DriveBackupError(
      'Google Drive is disconnected. Connect your Google Drive account to resume automatic backups.',
      false,
      'DRIVE_DISCONNECTED',
    )
  }

  const nowPlusBuffer = Date.now() + 2 * 60 * 1000
  const isAccessValid =
    config.encryptedAccessToken &&
    config.tokenExpiresAt &&
    config.tokenExpiresAt.getTime() > nowPlusBuffer

  if (isAccessValid && config.encryptedAccessToken) {
    return {
      accessToken: decryptSecret(config.encryptedAccessToken),
      driveFolderId: config.driveFolderId,
      serviceConfigId: config.id,
    }
  }

  if (!config.encryptedRefreshToken) {
    await prisma.connectedServiceConfig.update({
      where: { id: config.id },
      data: { status: 'error' },
    })
    throw new DriveBackupError(
      'Google Drive access expired and no refresh token is stored. Please reconnect Google Drive.',
      false,
      'REFRESH_TOKEN_MISSING',
    )
  }

  const client = createDriveOAuthClient()
  client.setCredentials({ refresh_token: decryptSecret(config.encryptedRefreshToken) })

  try {
    const refreshed = await client.refreshAccessToken()
    const creds = refreshed.credentials
    if (!creds.access_token) {
      throw new Error('Refresh response did not include an access token.')
    }

    await prisma.connectedServiceConfig.update({
      where: { id: config.id },
      data: {
        encryptedAccessToken: encryptSecret(creds.access_token),
        ...(creds.refresh_token ? { encryptedRefreshToken: encryptSecret(creds.refresh_token) } : {}),
        tokenExpiresAt: creds.expiry_date
          ? new Date(creds.expiry_date)
          : new Date(Date.now() + 55 * 60 * 1000),
        status: 'connected',
      },
    })

    return {
      accessToken: creds.access_token,
      driveFolderId: config.driveFolderId,
      serviceConfigId: config.id,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Token refresh failed'
    const isRevoked = /invalid_grant|revoked/i.test(message)
    if (isRevoked) {
      await prisma.connectedServiceConfig.update({
        where: { id: config.id },
        data: { status: 'disconnected', encryptedAccessToken: null, encryptedRefreshToken: null },
      })
    }
    throw new DriveBackupError(
      isRevoked
        ? 'Google Drive authorization was revoked. Please reconnect Google Drive.'
        : `Failed to refresh Google Drive token: ${message}`,
      !isRevoked,
      isRevoked ? 'TOKEN_REVOKED' : 'REFRESH_FAILED',
    )
  }
}

async function classifyDriveError(res: Response, action: string): Promise<DriveBackupError> {
  let detail = `${res.status} ${res.statusText}`
  try {
    const body = (await res.json()) as { error?: { message?: string; errors?: Array<{ reason?: string }> } }
    if (body.error?.message) detail = body.error.message
    const reason = body.error?.errors?.[0]?.reason ?? ''

    if (reason === 'storageQuotaExceeded' || /storage quota|insufficient/i.test(detail)) {
      return new DriveBackupError(
        'Insufficient Google Drive storage quota to complete this backup.',
        false,
        'QUOTA_EXCEEDED',
      )
    }
    if (res.status === 429 || reason === 'userRateLimitExceeded' || reason === 'rateLimitExceeded') {
      return new DriveBackupError(
        'Google Drive API rate limit reached. Will retry automatically with backoff.',
        true,
        'RATE_LIMITED',
      )
    }
    if (res.status === 401) {
      return new DriveBackupError('Google Drive authorization expired.', true, 'AUTH_EXPIRED')
    }
  } catch {
    // keep HTTP status fallback
  }

  const retryable = res.status >= 500 || res.status === 429 || res.status === 408
  return new DriveBackupError(`Google Drive ${action} failed: ${detail}`, retryable, `HTTP_${res.status}`)
}

export async function findOrCreateBackupFolder(
  accessToken: string,
  cachedFolderId?: string | null,
): Promise<string> {
  if (cachedFolderId) {
    const check = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cachedFolderId)}?fields=id,trashed`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    if (check.ok) {
      const meta = (await check.json()) as { id?: string; trashed?: boolean }
      if (meta.id && !meta.trashed) return meta.id
    }
  }

  const query = encodeURIComponent(
    `mimeType='application/vnd.google-apps.folder' and name='${DRIVE_BACKUP_FOLDER_NAME}' and trashed=false`,
  )
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=1`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  )
  if (!searchRes.ok) {
    throw await classifyDriveError(searchRes, 'folder lookup')
  }
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> }
  if (searchData.files?.[0]?.id) {
    return searchData.files[0].id
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: DRIVE_BACKUP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  })
  if (!createRes.ok) {
    throw await classifyDriveError(createRes, 'folder creation')
  }
  const created = (await createRes.json()) as { id: string }
  return created.id
}

export async function uploadFileToDrive(params: {
  accessToken: string
  folderId: string
  fileName: string
  mimeType: string
  buffer: Buffer
  existingDriveFileId?: string | null
}): Promise<{ id: string; name: string; sizeBytes: number; folderId: string }> {
  const boundary = `cv360_${Date.now().toString(36)}`
  const metadata = params.existingDriveFileId
    ? { name: params.fileName }
    : { name: params.fileName, parents: [params.folderId] }

  const preamble = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${params.mimeType || 'application/octet-stream'}\r\n\r\n`,
    'utf8',
  )
  const epilogue = Buffer.from(`\r\n--${boundary}--`, 'utf8')
  const body = Buffer.concat([preamble, params.buffer, epilogue])

  const url = params.existingDriveFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(params.existingDriveFileId)}?uploadType=multipart&fields=id,name,size,parents`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,parents'

  const method = params.existingDriveFileId ? 'PATCH' : 'POST'

  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    })
  } catch (err) {
    throw new DriveBackupError(
      err instanceof Error ? `Network error reaching Google Drive: ${err.message}` : 'Network error reaching Google Drive.',
      true,
      'NETWORK_ERROR',
    )
  }

  // If cached cloudFileId was deleted directly on Drive, recreate cleanly on next call
  if (params.existingDriveFileId && res.status === 404) {
    return uploadFileToDrive({ ...params, existingDriveFileId: null })
  }

  if (!res.ok) {
    throw await classifyDriveError(res, 'file upload')
  }

  const result = (await res.json()) as {
    id?: string
    name?: string
    size?: string
    parents?: string[]
  }
  if (!result.id) {
    throw new DriveBackupError(
      'Google Drive did not return a confirmed file ID for the uploaded backup.',
      true,
      'MISSING_CLOUD_FILE_ID',
    )
  }

  const confirmedSize =
    result.size !== undefined && Number.isFinite(Number(result.size))
      ? Number(result.size)
      : params.buffer.byteLength

  return {
    id: result.id,
    name: result.name ?? params.fileName,
    sizeBytes: confirmedSize,
    folderId: result.parents?.[0] ?? params.folderId,
  }
}

export interface DriveFileListingItem {
  id: string
  name: string
  sizeBytes: number
  modifiedTime: string | null
  md5Checksum: string | null
  folderId: string
}

export async function listFilesInBackupFolder(
  accessToken: string,
  folderId: string,
): Promise<DriveFileListingItem[]> {
  const query = encodeURIComponent(`'${folderId}' in parents and trashed=false`)
  const fields = encodeURIComponent('files(id,name,size,modifiedTime,md5Checksum,parents)')
  const items: DriveFileListingItem[] = []
  let pageToken: string | undefined

  do {
    const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${query}&fields=nextPageToken,${fields}&pageSize=100${tokenParam}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    if (!res.ok) {
      throw await classifyDriveError(res, 'backup folder listing')
    }
    const data = (await res.json()) as {
      nextPageToken?: string
      files?: Array<{
        id: string
        name: string
        size?: string
        modifiedTime?: string
        md5Checksum?: string
        parents?: string[]
      }>
    }
    for (const f of data.files ?? []) {
      items.push({
        id: f.id,
        name: f.name,
        sizeBytes: f.size ? Number(f.size) : 0,
        modifiedTime: f.modifiedTime ?? null,
        md5Checksum: f.md5Checksum ?? null,
        folderId: f.parents?.[0] ?? folderId,
      })
    }
    pageToken = data.nextPageToken
  } while (pageToken)

  return items
}

export async function revokeDriveToken(encryptedToken: string | null): Promise<void> {
  if (!encryptedToken) return
  try {
    const token = decryptSecret(encryptedToken)
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
      method: 'POST',
    })
  } catch {
    // Best-effort revoke
  }
}

export async function downloadFileFromDrive(
  accessToken: string,
  driveFileId: string,
): Promise<Buffer> {
  let res: Response
  try {
    res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
  } catch (err) {
    throw new DriveBackupError(
      err instanceof Error ? `Network error downloading from Google Drive: ${err.message}` : 'Network error downloading from Google Drive.',
      true,
      'NETWORK_ERROR',
    )
  }
  if (!res.ok) {
    throw await classifyDriveError(res, 'file download')
  }
  const ab = await res.arrayBuffer()
  return Buffer.from(ab)
}
