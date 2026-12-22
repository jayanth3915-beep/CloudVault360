/**
 * Real AWS Integration Verification Script for CloudVault 360.
 * Run on the EC2 instance (with CloudVault360-EC2-Role attached) or with local AWS CLI credentials:
 *
 *   cd server
 *   AWS_REGION=ap-south-1 AWS_S3_BUCKET=cloudvault360-kanyarasi AWS_DYNAMODB_TABLE=CloudVault360Metadata \
 *     npx tsx scripts/test-aws-real.ts
 *
 * Tests real S3 (upload -> head -> list -> download -> overwrite v2 -> list versions -> restore v1 -> delete)
 * and real DynamoDB (PutItem -> GetItem -> Query -> UpdateItem -> Version Put/Query -> DeleteItem cleanup).
 */
import assert from 'node:assert/strict'
import { env } from '../src/config/env.js'
import { s3Storage } from '../src/storage/s3.storage.js'
import { backupSk, dynamoMetadata, fileSk, userPk, versionSk } from '../src/services/dynamo.service.js'

async function main() {
  if (!env.HAS_AWS_PRIMARY) {
    console.error(
      'AWS_REGION, AWS_S3_BUCKET, and AWS_DYNAMODB_TABLE must be set to run real AWS tests.',
    )
    process.exit(1)
  }

  const testUser = `smoke-${Date.now()}`
  const testFile = `file-${Date.now()}`
  const filename = 'cloudvault-smoke.txt'
  let s3Key = ''
  let v1: string | null = null
  let v2: string | null = null
  const createdVersions: string[] = []

  try {
    console.log(`1) Checking S3 bucket "${env.AWS_S3_BUCKET}" & versioning...`)
    const bucketHealth = await s3Storage.verifyBucketConfig()
    assert.equal(bucketHealth.reachable, true, bucketHealth.error)
    assert.equal(bucketHealth.versioningStatus, 'Enabled', `Expected versioning Enabled, got ${bucketHealth.versioningStatus}`)
    console.log('   PASS S3 bucket reachable & versioning Enabled')

    console.log(`2) Checking DynamoDB table "${env.AWS_DYNAMODB_TABLE}"...`)
    const tableHealth = await dynamoMetadata.verifyTable()
    assert.equal(tableHealth.reachable, true, tableHealth.error)
    console.log('   PASS DynamoDB table reachable:', tableHealth.status)

    console.log('3) Uploading v1 to S3...')
    const up1 = await s3Storage.uploadObject({
      userId: testUser,
      fileId: testFile,
      filename,
      buffer: Buffer.from('version-1-content'),
      mimeType: 'text/plain',
    })
    s3Key = up1.key
    v1 = up1.versionId
    assert.ok(v1, 'Expected real S3 VersionId for v1')
    createdVersions.push(v1)
    console.log(`   PASS uploaded v1 (${up1.sizeBytes} bytes, versionId=${v1})`)

    console.log('4) Downloading & listing S3 object...')
    const listRes = await s3Storage.listUserObjects(testUser)
    assert.ok(listRes.some((o) => o.key === s3Key))
    const dl1 = await s3Storage.getObjectBuffer(s3Key, v1)
    assert.equal(dl1.toString('utf8'), 'version-1-content')
    console.log('   PASS list & download v1 verified')

    console.log('5) Uploading v2 & listing versions...')
    const up2 = await s3Storage.uploadObject({
      userId: testUser,
      fileId: testFile,
      filename,
      buffer: Buffer.from('version-2-updated-content'),
      mimeType: 'text/plain',
      existingKey: s3Key,
    })
    v2 = up2.versionId
    assert.ok(v2 && v2 !== v1, 'Expected distinct VersionId for v2')
    createdVersions.push(v2)
    const versions = await s3Storage.listObjectVersions(s3Key)
    assert.ok(versions.length >= 2)
    console.log(`   PASS v2 uploaded & ${versions.length} versions listed`)

    console.log('6) Restoring v1 via CopyObjectCommand...')
    const restored = await s3Storage.restoreObjectVersion(s3Key, v1)
    if (restored.versionId) createdVersions.push(restored.versionId)
    const dlRestored = await s3Storage.getObjectBuffer(s3Key, restored.versionId)
    assert.equal(dlRestored.toString('utf8'), 'version-1-content')
    console.log(`   PASS restored v1 as new versionId=${restored.versionId}`)

    console.log('7) Testing DynamoDB PutItem, GetItem, Query, UpdateItem, Version metadata...')
    const now = new Date().toISOString()
    await dynamoMetadata.putFileMetadata({
      userId: testUser,
      fileId: testFile,
      originalFilename: filename,
      s3Bucket: env.AWS_S3_BUCKET,
      s3ObjectKey: s3Key,
      s3VersionId: restored.versionId ?? v1,
      sizeBytes: up1.sizeBytes,
      mimeType: 'text/plain',
      checksum: up1.checksum,
      uploadTimestamp: now,
      backupProvider: 'amazon_s3',
      backupStatus: 'completed',
      backupCompletedAt: now,
      isDeleted: false,
    })
    await dynamoMetadata.putVersionMetadata({
      userId: testUser,
      fileId: testFile,
      versionId: v1,
      filename,
      s3Bucket: env.AWS_S3_BUCKET,
      s3Key,
      sizeBytes: up1.sizeBytes,
      contentType: 'text/plain',
      checksum: up1.checksum,
      createdAt: now,
      backupDestination: `s3://${env.AWS_S3_BUCKET}/${s3Key}`,
    })
    await dynamoMetadata.putBackupRecord({
      backupId: `smoke-${testFile}`,
      userId: testUser,
      fileId: testFile,
      originalFilename: filename,
      provider: 'amazon_s3',
      status: 'completed',
      s3Bucket: env.AWS_S3_BUCKET,
      s3ObjectKey: s3Key,
      s3VersionId: v1,
      sizeBytes: up1.sizeBytes,
      startedAt: now,
      completedAt: now,
    })
    const got = await dynamoMetadata.getFileMetadata(testUser, testFile)
    assert.equal(got?.originalFilename, filename)
    const queried = await dynamoMetadata.listUserFiles(testUser)
    assert.equal(queried.length, 1)
    const verMeta = await dynamoMetadata.listFileVersionMetadata(testUser, testFile)
    assert.equal(verMeta.length, 1)
    await dynamoMetadata.updateFileRecoveryStatus({
      userId: testUser,
      fileId: testFile,
      recoveryStatus: 'completed',
      newVersionId: restored.versionId,
    })
    console.log('   PASS DynamoDB Put/Get/Query/Update/Version metadata verified')

    console.log('\nALL REAL AWS S3 + DYNAMODB INTEGRATION TESTS PASSED!')
  } finally {
    console.log('Cleaning up test objects & metadata...')
    if (s3Key) {
      for (const vid of createdVersions) {
        try {
          await s3Storage.deleteObject(s3Key, vid)
        } catch {
          // ignore cleanup error
        }
      }
    }
    try {
      await dynamoMetadata.deleteItem(userPk(testUser), fileSk(testFile))
      await dynamoMetadata.deleteItem(userPk(testUser), versionSk(testFile, v1 ?? 'none'))
      await dynamoMetadata.deleteItem(userPk(testUser), backupSk(`smoke-${testFile}`))
    } catch {
      // ignore cleanup error
    }
    console.log('Cleanup done.')
  }
}

main().catch((err) => {
  console.error('REAL AWS TEST FAILED:', err instanceof Error ? err.message : err)
  process.exit(1)
})
