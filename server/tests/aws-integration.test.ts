import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { describe, it } from 'node:test'
import {
  buildS3ObjectKey,
  buildUserS3Prefix,
  classifyAwsError,
  S3StorageService,
  withAwsRetry,
} from '../src/storage/s3.storage.js'
import {
  backupSk,
  DynamoMetadataService,
  fileSk,
  recoverySk,
  userPk,
  versionSk,
} from '../src/services/dynamo.service.js'
import { S3Client } from '@aws-sdk/client-s3'
import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'

function makeFakeS3(handler: (cmd: unknown) => Promise<unknown>): S3Client {
  const real = new S3Client({
    region: 'ap-south-1',
    credentials: { accessKeyId: 'unit-test-key', secretAccessKey: 'unit-test-secret' },
  })
  real.send = handler as typeof real.send
  return real
}

function makeFakeDocClient(handler: (cmd: unknown) => Promise<unknown>): DynamoDBDocumentClient {
  return { send: handler } as unknown as DynamoDBDocumentClient
}

describe('Amazon S3 key scoping & security', () => {
  it('builds user-scoped S3 object keys with or without prefix and strips traversal characters', () => {
    const prefixed = buildS3ObjectKey('user-123', 'file-456', '../../report final.pdf', 'cloudvault360')
    assert.equal(prefixed, 'cloudvault360/users/user-123/files/file-456/.._.._report_final.pdf')
    assert.ok(!prefixed.includes('/../../'))

    const direct = buildS3ObjectKey('user-123', 'file-456', 'notes.txt', '')
    assert.equal(direct, 'users/user-123/files/file-456/notes.txt')
    assert.equal(buildUserS3Prefix('user-123', ''), 'users/user-123/files/')
  })

  it('retries transient AWS errors with exponential backoff and stops on non-retryable errors', async () => {
    let attempts = 0
    const ok = await withAwsRetry(
      async () => {
        attempts += 1
        if (attempts < 2) {
          throw { name: 'SlowDown', message: 'throttle', $metadata: { httpStatusCode: 503 } }
        }
        return 'ok'
      },
      'S3 retry test',
      3,
      5,
    )
    assert.equal(ok, 'ok')
    assert.equal(attempts, 2)

    let deniedAttempts = 0
    await assert.rejects(
      () =>
        withAwsRetry(
          async () => {
            deniedAttempts += 1
            throw { name: 'AccessDenied', message: 'denied', $metadata: { httpStatusCode: 403 } }
          },
          'S3 denied test',
          3,
          5,
        ),
      /permission denied/i,
    )
    assert.equal(deniedAttempts, 1)
  })

  it('classifies IAM, credential, missing bucket/table, and quota errors safely', () => {
    const credErr = classifyAwsError({ name: 'CredentialsProviderError', message: 'no creds' }, 'S3 upload')
    assert.equal(credErr.awsCode, 'AWS_CREDENTIALS_ERROR')
    assert.equal(credErr.retryable, false)

    const iamErr = classifyAwsError({ name: 'AccessDenied', message: 'denied', $metadata: { httpStatusCode: 403 } }, 'S3 delete')
    assert.equal(iamErr.awsCode, 'AWS_ACCESS_DENIED')
    assert.equal(iamErr.statusCode, 403)

    const bucketErr = classifyAwsError({ name: 'NoSuchBucket', message: 'missing' }, 'S3 upload')
    assert.equal(bucketErr.awsCode, 'S3_BUCKET_NOT_FOUND')

    const tableErr = classifyAwsError({ name: 'ResourceNotFoundException', message: 'missing' }, 'DynamoDB put')
    assert.equal(tableErr.awsCode, 'DYNAMODB_TABLE_NOT_FOUND')

    const quotaErr = classifyAwsError({ name: 'StorageQuotaExceeded', message: 'StorageLimit' }, 'S3 upload')
    assert.equal(quotaErr.awsCode, 'AWS_QUOTA_EXCEEDED')
    assert.equal(quotaErr.retryable, true)
  })
})

describe('S3StorageService (unit tests with mocked S3Client)', () => {
  it('uploads with SSE and returns versionId + checksum', async () => {
    const sent: Array<{ input: Record<string, unknown> }> = []
    const s3 = new S3StorageService({
      bucket: 'unit-test-bucket',
      region: 'ap-south-1',
      sse: 'AES256',
      client: makeFakeS3(async (cmd) => {
        sent.push(cmd as { input: Record<string, unknown> })
        return { ETag: '"abc123"', VersionId: 'ver-001' }
      }),
    })

    const res = await s3.uploadObject({
      userId: 'u1',
      fileId: 'f1',
      filename: 'hello.txt',
      buffer: Buffer.from('hello s3 world'),
      mimeType: 'text/plain',
    })

    assert.equal(res.bucket, 'unit-test-bucket')
    assert.equal(res.key, 'users/u1/files/f1/hello.txt')
    assert.equal(res.versionId, 'ver-001')
    assert.equal(res.etag, 'abc123')
    assert.equal(res.sizeBytes, 14)
    assert.equal(sent[0].input.ServerSideEncryption, 'AES256')
  })

  it('downloads object bytes via GetObjectCommand', async () => {
    const s3 = new S3StorageService({
      bucket: 'unit-test-bucket',
      region: 'ap-south-1',
      client: makeFakeS3(async () => ({
        Body: Readable.from([Buffer.from('recovered '), Buffer.from('bytes')]),
        ContentType: 'text/plain',
        ContentLength: 15,
        VersionId: 'ver-002',
      })),
    })

    const buf = await s3.getObjectBuffer('cloudvault360/users/u1/files/f1/hello.txt', 'ver-002')
    assert.equal(buf.toString('utf8'), 'recovered bytes')
  })

  it('deletes object and reports delete marker', async () => {
    const s3 = new S3StorageService({
      bucket: 'unit-test-bucket',
      region: 'ap-south-1',
      client: makeFakeS3(async () => ({ VersionId: 'dm-1', DeleteMarker: true })),
    })
    const res = await s3.deleteObject('cloudvault360/users/u1/files/f1/hello.txt')
    assert.equal(res.deleteMarker, true)
    assert.equal(res.versionId, 'dm-1')
  })

  it('lists versions & delete markers sorted newest-first', async () => {
    const key = 'cloudvault360/users/u1/files/f1/hello.txt'
    const s3 = new S3StorageService({
      bucket: 'unit-test-bucket',
      region: 'ap-south-1',
      client: makeFakeS3(async () => ({
        Versions: [
          { Key: key, VersionId: 'v1', IsLatest: false, Size: 10, LastModified: new Date('2026-01-01T00:00:00Z'), ETag: '"e1"' },
          { Key: 'other-key', VersionId: 'vx', IsLatest: true, Size: 5, LastModified: new Date('2026-01-03T00:00:00Z') },
        ],
        DeleteMarkers: [
          { Key: key, VersionId: 'dm1', IsLatest: true, LastModified: new Date('2026-01-02T00:00:00Z') },
        ],
      })),
    })

    const versions = await s3.listObjectVersions(key)
    assert.equal(versions.length, 2)
    assert.equal(versions[0].versionId, 'dm1')
    assert.equal(versions[0].isDeleteMarker, true)
    assert.equal(versions[1].versionId, 'v1')
  })

  it('lists user objects strictly under user prefix', async () => {
    let capturedPrefix = ''
    const s3 = new S3StorageService({
      bucket: 'cloudvault360-kanyarasi',
      region: 'ap-south-1',
      prefix: '',
      client: makeFakeS3(async (cmd) => {
        capturedPrefix = String((cmd as { input: { Prefix: string } }).input.Prefix)
        return {
          Contents: [
            { Key: 'users/u1/files/f1/hello.txt', Size: 14, ETag: '"e1"', LastModified: new Date() },
          ],
          IsTruncated: false,
        }
      }),
    })
    const objs = await s3.listUserObjects('u1')
    assert.equal(capturedPrefix, 'users/u1/files/')
    assert.equal(objs.length, 1)
    assert.equal(objs[0].sizeBytes, 14)
  })

  it('restores historical S3 version via CopyObjectCommand', async () => {
    let capturedCopySource = ''
    const s3 = new S3StorageService({
      bucket: 'unit-test-bucket',
      region: 'ap-south-1',
      client: makeFakeS3(async (cmd) => {
        capturedCopySource = String((cmd as { input: { CopySource: string } }).input.CopySource)
        return { VersionId: 'v3-restored', CopyObjectResult: { ETag: '"restored"' } }
      }),
    })

    const res = await s3.restoreObjectVersion('cloudvault360/users/u1/files/f1/hello.txt', 'v1')
    assert.equal(res.versionId, 'v3-restored')
    assert.ok(capturedCopySource.includes('?versionId=v1'))
  })
})

describe('DynamoMetadataService (unit tests with mocked DocumentClient)', () => {
  it('uses strict single-table PK/SK patterns and never scans', async () => {
    const store = new Map<string, Record<string, unknown>>()
    const dynamo = new DynamoMetadataService({
      tableName: 'CloudVault360Metadata',
      region: 'ap-south-1',
      docClient: makeFakeDocClient(async (cmd) => {
        const c = cmd as { constructor: { name: string }; input: Record<string, unknown> }
        if (c.constructor.name === 'PutCommand') {
          const item = c.input.Item as Record<string, unknown>
          const k = `${item.PK}|${item.SK}`
          if (String(c.input.ConditionExpression ?? '').includes('attribute_not_exists') && store.has(k)) {
            const err = new Error('exists')
            err.name = 'ConditionalCheckFailedException'
            throw err
          }
          store.set(k, item)
          return {}
        }
        if (c.constructor.name === 'QueryCommand') {
          const vals = c.input.ExpressionAttributeValues as Record<string, string>
          const pk = vals[':pk']
          const prefix = vals[':prefix']
          const items = Array.from(store.values()).filter(
            (i) => i.PK === pk && String(i.SK).startsWith(prefix),
          )
          return { Items: items }
        }
        if (c.constructor.name === 'UpdateCommand') {
          const key = c.input.Key as { PK: string; SK: string }
          const k = `${key.PK}|${key.SK}`
          const existing = store.get(k)
          if (!existing) {
            const err = new Error('missing')
            err.name = 'ConditionalCheckFailedException'
            throw err
          }
          const vals = c.input.ExpressionAttributeValues as Record<string, unknown>
          store.set(k, {
            ...existing,
            driveBackupStatus: vals[':st'],
            driveFileId: vals[':fid'],
            driveBackupAt: vals[':at'],
          })
          return {}
        }
        if (c.constructor.name === 'DeleteCommand') {
          const key = c.input.Key as { PK: string; SK: string }
          store.delete(`${key.PK}|${key.SK}`)
          return {}
        }
        throw new Error(`Unexpected command: ${c.constructor.name}`)
      }),
    })

    // Write user A & user B files
    await dynamo.putFileMetadata({
      userId: 'alice',
      fileId: 'f1',
      originalFilename: 'alice.pdf',
      s3Bucket: 'bucket',
      s3ObjectKey: 'k1',
      s3VersionId: 'v1',
      sizeBytes: 100,
      mimeType: 'application/pdf',
      checksum: 'sha-a',
      uploadTimestamp: '2026-12-22T00:00:00Z',
      backupProvider: 'amazon_s3',
      backupStatus: 'completed',
      backupCompletedAt: '2026-12-22T00:00:01Z',
      isDeleted: false,
    })
    await dynamo.putFileMetadata({
      userId: 'bob',
      fileId: 'f2',
      originalFilename: 'bob.pdf',
      s3Bucket: 'bucket',
      s3ObjectKey: 'k2',
      s3VersionId: 'v2',
      sizeBytes: 200,
      mimeType: 'application/pdf',
      checksum: 'sha-b',
      uploadTimestamp: '2026-12-22T00:00:00Z',
      backupProvider: 'amazon_s3',
      backupStatus: 'completed',
      backupCompletedAt: '2026-12-22T00:00:01Z',
      isDeleted: false,
    })

    // Cross-user isolation check via QueryCommand
    const aliceFiles = await dynamo.listUserFiles('alice')
    assert.equal(aliceFiles.length, 1)
    assert.equal(aliceFiles[0].PK, userPk('alice'))
    assert.equal(aliceFiles[0].SK, fileSk('f1'))
    assert.equal(aliceFiles[0].originalFilename, 'alice.pdf')

    // Secondary Google Drive update
    await dynamo.updateFileDriveBackupStatus({
      userId: 'alice',
      fileId: 'f1',
      driveBackupStatus: 'completed',
      driveFileId: 'drive-123',
      driveBackupAt: '2026-12-22T00:05:00Z',
    })
    const aliceAfter = await dynamo.listUserFiles('alice')
    assert.equal(aliceAfter[0].driveBackupStatus, 'completed')
    assert.equal(aliceAfter[0].driveFileId, 'drive-123')

    // Idempotent BACKUP# conditional write
    const backup = {
      backupId: 'b1',
      userId: 'alice',
      fileId: 'f1',
      originalFilename: 'alice.pdf',
      provider: 'amazon_s3' as const,
      status: 'completed' as const,
      sizeBytes: 100,
      startedAt: '2026-12-22T00:00:00Z',
      completedAt: '2026-12-22T00:00:01Z',
    }
    await dynamo.putBackupRecord(backup)
    await dynamo.putBackupRecord(backup) // duplicate ignored gracefully
    const aliceBackups = await dynamo.listUserBackups('alice')
    assert.equal(aliceBackups.length, 1)
    assert.equal(aliceBackups[0].SK, backupSk('b1'))

    // RECOVERY# record
    await dynamo.putRecoveryRecord({
      recoveryId: 'r1',
      userId: 'alice',
      fileId: 'f1',
      originalFilename: 'alice.pdf',
      source: 'amazon_s3',
      restoredVersionId: 'v1',
      newVersionId: 'v3',
      bytesRestored: 100,
      status: 'completed',
      restoredAt: '2026-12-22T00:10:00Z',
      destination: '/Restored',
    })
    const aliceRecoveries = await dynamo.listUserRecoveries('alice')
    assert.equal(aliceRecoveries.length, 1)
    assert.equal(aliceRecoveries[0].SK, recoverySk('r1'))

    // VERSION# metadata (PK=USER#alice, SK=FILE#f1#VERSION#v1)
    await dynamo.putVersionMetadata({
      userId: 'alice',
      fileId: 'f1',
      versionId: 'v1',
      filename: 'alice.pdf',
      s3Bucket: 'cloudvault360-kanyarasi',
      s3Key: 'users/alice/files/f1/alice.pdf',
      sizeBytes: 100,
      contentType: 'application/pdf',
      checksum: 'sha-a',
      createdAt: '2026-12-22T00:00:00Z',
      backupDestination: 's3://cloudvault360-kanyarasi/users/alice/files/f1/alice.pdf',
    })
    const vers = await dynamo.listFileVersionMetadata('alice', 'f1')
    assert.equal(vers.length, 1)
    assert.equal(vers[0].SK, versionSk('f1', 'v1'))

    // Canonical metadata aliases + DeleteItem cleanup
    assert.equal(aliceFiles[0].filename, 'alice.pdf')
    assert.equal(aliceFiles[0].s3Key, 'k1')
    assert.equal(aliceFiles[0].contentType, 'application/pdf')
    assert.equal(aliceFiles[0].fileSize, 100)
    await dynamo.deleteFileMetadata('alice', 'f1')
    const afterDelete = await dynamo.listUserFiles('alice')
    assert.equal(afterDelete.length, 0)
  })
})
