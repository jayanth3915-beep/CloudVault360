import { DescribeTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb'
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb'
import { env } from '../config/env.js'
import { classifyAwsError, withAwsRetry } from '../storage/s3.storage.js'

export interface DynamoFileMetadataItem {
  PK: string
  SK: string
  entityType: 'FILE'
  userId: string
  fileId: string
  originalFilename: string
  s3Bucket: string
  s3ObjectKey: string
  s3VersionId: string | null
  sizeBytes: number
  mimeType: string
  checksum: string
  uploadTimestamp: string
  backupProvider: string
  backupStatus: 'pending' | 'processing' | 'completed' | 'failed'
  backupCompletedAt: string | null
  // Canonical aliases matching CloudVault 360 DynamoDB schema specification
  filename?: string
  s3Key?: string
  contentType?: string
  fileSize?: number
  createdAt?: string
  backupDestination?: string
  recoveryStatus?: string | null
  driveBackupStatus?: string | null
  driveFileId?: string | null
  driveBackupAt?: string | null
  isDeleted: boolean
  updatedAt: string
}

export interface DynamoVersionMetadataItem {
  PK: string
  SK: string
  entityType: 'VERSION'
  userId: string
  fileId: string
  versionId: string
  filename: string
  s3Bucket: string
  s3Key: string
  sizeBytes: number
  contentType: string
  checksum?: string | null
  createdAt: string
  backupDestination: string
}

export interface DynamoBackupRecordItem {
  PK: string
  SK: string
  entityType: 'BACKUP'
  backupId: string
  userId: string
  fileId: string
  originalFilename: string
  provider: 'amazon_s3' | 'google_drive'
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'retrying'
  s3Bucket?: string | null
  s3ObjectKey?: string | null
  s3VersionId?: string | null
  cloudFileId?: string | null
  sizeBytes: number
  startedAt: string
  completedAt: string | null
  errorMessage?: string | null
  idempotencyKey?: string | null
}

export interface DynamoRecoveryRecordItem {
  PK: string
  SK: string
  entityType: 'RECOVERY'
  recoveryId: string
  userId: string
  fileId: string
  originalFilename: string
  source: 'amazon_s3' | 'google_drive'
  restoredVersionId?: string | null
  newVersionId?: string | null
  bytesRestored: number
  status: 'completed' | 'failed'
  restoredAt: string
  destination: string
  errorMessage?: string | null
}

export function userPk(userId: string): string {
  return `USER#${userId}`
}
export function fileSk(fileId: string): string {
  return `FILE#${fileId}`
}
export function backupSk(backupId: string): string {
  return `BACKUP#${backupId}`
}
export function recoverySk(recoveryId: string): string {
  return `RECOVERY#${recoveryId}`
}
export function versionSk(fileId: string, versionId: string): string {
  return `FILE#${fileId}#VERSION#${versionId}`
}

export class DynamoMetadataService {
  private readonly docClient: DynamoDBDocumentClient
  private readonly rawClient: DynamoDBClient
  private readonly tableName: string

  constructor(options?: {
    docClient?: DynamoDBDocumentClient
    rawClient?: DynamoDBClient
    tableName?: string
    region?: string
  }) {
    const region = options?.region ?? env.AWS_REGION
    // Uses AWS SDK default credential provider chain (EC2 IAM Role / AWS CLI / env)
    this.rawClient = options?.rawClient ?? new DynamoDBClient(region ? { region } : {})
    this.docClient =
      options?.docClient ??
      DynamoDBDocumentClient.from(this.rawClient, {
        marshallOptions: { removeUndefinedValues: true },
      })
    this.tableName = options?.tableName ?? env.AWS_DYNAMODB_TABLE
  }

  private assertConfigured(): void {
    if (!this.tableName) {
      throw classifyAwsError(
        { name: 'ResourceNotFoundException', message: 'AWS_DYNAMODB_TABLE is not configured.' },
        'DynamoDB configuration check',
      )
    }
  }

  isConfigured(): boolean {
    return Boolean(this.tableName && env.AWS_REGION)
  }

  async verifyTable(): Promise<{ reachable: boolean; status: string; error?: string }> {
    if (!this.tableName) {
      return { reachable: false, status: 'not_configured' }
    }
    try {
      const res = await this.rawClient.send(
        new DescribeTableCommand({ TableName: this.tableName }),
      )
      return { reachable: true, status: res.Table?.TableStatus ?? 'ACTIVE' }
    } catch (err) {
      const classified = classifyAwsError(err, 'DynamoDB table health check')
      return { reachable: false, status: 'unreachable', error: classified.message }
    }
  }

  async putFileMetadata(item: Omit<DynamoFileMetadataItem, 'PK' | 'SK' | 'entityType' | 'updatedAt'>): Promise<DynamoFileMetadataItem> {
    this.assertConfigured()
    const record: DynamoFileMetadataItem = {
      PK: userPk(item.userId),
      SK: fileSk(item.fileId),
      entityType: 'FILE',
      ...item,
      filename: item.filename ?? item.originalFilename,
      s3Key: item.s3Key ?? item.s3ObjectKey,
      contentType: item.contentType ?? item.mimeType,
      fileSize: item.fileSize ?? item.sizeBytes,
      createdAt: item.createdAt ?? item.uploadTimestamp,
      backupDestination: item.backupDestination ?? `s3://${item.s3Bucket}/${item.s3ObjectKey}`,
      recoveryStatus: item.recoveryStatus ?? null,
      updatedAt: new Date().toISOString(),
    }
    try {
      await withAwsRetry(
        () =>
          this.docClient.send(
            new PutCommand({
              TableName: this.tableName,
              Item: record,
            }),
          ),
        'DynamoDB putFileMetadata',
      )
      return record
    } catch (err) {
      throw classifyAwsError(err, 'DynamoDB putFileMetadata')
    }
  }

  async putVersionMetadata(
    item: Omit<DynamoVersionMetadataItem, 'PK' | 'SK' | 'entityType'>,
  ): Promise<DynamoVersionMetadataItem> {
    this.assertConfigured()
    const record: DynamoVersionMetadataItem = {
      PK: userPk(item.userId),
      SK: versionSk(item.fileId, item.versionId),
      entityType: 'VERSION',
      ...item,
    }
    try {
      await withAwsRetry(
        () =>
          this.docClient.send(
            new PutCommand({
              TableName: this.tableName,
              Item: record,
            }),
          ),
        'DynamoDB putVersionMetadata',
      )
      return record
    } catch (err) {
      throw classifyAwsError(err, 'DynamoDB putVersionMetadata')
    }
  }

  async listFileVersionMetadata(userId: string, fileId: string): Promise<DynamoVersionMetadataItem[]> {
    this.assertConfigured()
    try {
      const res = await withAwsRetry(
        () =>
          this.docClient.send(
            new QueryCommand({
              TableName: this.tableName,
              KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
              ExpressionAttributeValues: {
                ':pk': userPk(userId),
                ':prefix': `FILE#${fileId}#VERSION#`,
              },
              ScanIndexForward: false,
            }),
          ),
        'DynamoDB listFileVersionMetadata',
      )
      return (res.Items as DynamoVersionMetadataItem[] | undefined) ?? []
    } catch (err) {
      throw classifyAwsError(err, 'DynamoDB listFileVersionMetadata')
    }
  }

  async deleteItem(pk: string, sk: string): Promise<void> {
    this.assertConfigured()
    try {
      await withAwsRetry(
        () =>
          this.docClient.send(
            new DeleteCommand({
              TableName: this.tableName,
              Key: { PK: pk, SK: sk },
            }),
          ),
        'DynamoDB deleteItem',
      )
    } catch (err) {
      throw classifyAwsError(err, 'DynamoDB deleteItem')
    }
  }

  async deleteFileMetadata(userId: string, fileId: string): Promise<void> {
    await this.deleteItem(userPk(userId), fileSk(fileId))
  }

  async updateFileRecoveryStatus(params: {
    userId: string
    fileId: string
    recoveryStatus: string
    newVersionId?: string | null
  }): Promise<void> {
    this.assertConfigured()
    try {
      await withAwsRetry(
        () =>
          this.docClient.send(
            new UpdateCommand({
              TableName: this.tableName,
              Key: { PK: userPk(params.userId), SK: fileSk(params.fileId) },
              UpdateExpression: params.newVersionId
                ? 'SET recoveryStatus = :rs, s3VersionId = :vid, updatedAt = :u'
                : 'SET recoveryStatus = :rs, updatedAt = :u',
              ExpressionAttributeValues: params.newVersionId
                ? {
                    ':rs': params.recoveryStatus,
                    ':vid': params.newVersionId,
                    ':u': new Date().toISOString(),
                  }
                : {
                    ':rs': params.recoveryStatus,
                    ':u': new Date().toISOString(),
                  },
              ConditionExpression: 'attribute_exists(PK) AND attribute_exists(SK)',
            }),
          ),
        'DynamoDB updateFileRecoveryStatus',
      )
    } catch (err) {
      const e = err as { name?: string }
      if (e?.name === 'ConditionalCheckFailedException') return
      throw classifyAwsError(err, 'DynamoDB updateFileRecoveryStatus')
    }
  }

  async getFileMetadata(userId: string, fileId: string): Promise<DynamoFileMetadataItem | null> {
    this.assertConfigured()
    try {
      const res = await this.docClient.send(
        new GetCommand({
          TableName: this.tableName,
          Key: { PK: userPk(userId), SK: fileSk(fileId) },
        }),
      )
      return (res.Item as DynamoFileMetadataItem | undefined) ?? null
    } catch (err) {
      throw classifyAwsError(err, 'DynamoDB getFileMetadata')
    }
  }

  /**
   * Lists a user's AWS file metadata strictly via Query on PK=USER#{userId}, begins_with(SK, 'FILE#').
   * Never performs a table Scan.
   */
  async listUserFiles(userId: string): Promise<DynamoFileMetadataItem[]> {
    this.assertConfigured()
    try {
      const res = await this.docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          ExpressionAttributeValues: {
            ':pk': userPk(userId),
            ':prefix': 'FILE#',
          },
        }),
      )
      const items = (res.Items as DynamoFileMetadataItem[] | undefined) ?? []
      // Exclude FILE#{fileId}#VERSION#{versionId} records from top-level file listing
      return items.filter((item) => !item.SK.includes('#VERSION#'))
    } catch (err) {
      throw classifyAwsError(err, 'DynamoDB listUserFiles')
    }
  }

  async updateFileDriveBackupStatus(params: {
    userId: string
    fileId: string
    driveBackupStatus: string
    driveFileId?: string | null
    driveBackupAt?: string | null
  }): Promise<void> {
    this.assertConfigured()
    try {
      await this.docClient.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { PK: userPk(params.userId), SK: fileSk(params.fileId) },
          UpdateExpression:
            'SET driveBackupStatus = :st, driveFileId = :fid, driveBackupAt = :at, updatedAt = :u',
          ExpressionAttributeValues: {
            ':st': params.driveBackupStatus,
            ':fid': params.driveFileId ?? null,
            ':at': params.driveBackupAt ?? null,
            ':u': new Date().toISOString(),
          },
          ConditionExpression: 'attribute_exists(PK) AND attribute_exists(SK)',
        }),
      )
    } catch (err) {
      const e = err as { name?: string }
      if (e?.name === 'ConditionalCheckFailedException') return
      throw classifyAwsError(err, 'DynamoDB updateFileDriveBackupStatus')
    }
  }

  async markFileDeleted(userId: string, fileId: string, isDeleted: boolean): Promise<void> {
    this.assertConfigured()
    try {
      await this.docClient.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { PK: userPk(userId), SK: fileSk(fileId) },
          UpdateExpression: 'SET isDeleted = :d, updatedAt = :u',
          ExpressionAttributeValues: {
            ':d': isDeleted,
            ':u': new Date().toISOString(),
          },
          ConditionExpression: 'attribute_exists(PK) AND attribute_exists(SK)',
        }),
      )
    } catch (err) {
      const e = err as { name?: string }
      if (e?.name === 'ConditionalCheckFailedException') return
      throw classifyAwsError(err, 'DynamoDB markFileDeleted')
    }
  }

  /**
   * Conditional write prevents duplicate backup activity records (idempotent).
   */
  async putBackupRecord(
    item: Omit<DynamoBackupRecordItem, 'PK' | 'SK' | 'entityType'>,
  ): Promise<DynamoBackupRecordItem> {
    this.assertConfigured()
    const record: DynamoBackupRecordItem = {
      PK: userPk(item.userId),
      SK: backupSk(item.backupId),
      entityType: 'BACKUP',
      ...item,
    }
    try {
      await this.docClient.send(
        new PutCommand({
          TableName: this.tableName,
          Item: record,
          ConditionExpression: 'attribute_not_exists(PK) AND attribute_not_exists(SK)',
        }),
      )
      return record
    } catch (err) {
      const e = err as { name?: string }
      if (e?.name === 'ConditionalCheckFailedException') {
        return record
      }
      throw classifyAwsError(err, 'DynamoDB putBackupRecord')
    }
  }

  async listUserBackups(userId: string, limit = 100): Promise<DynamoBackupRecordItem[]> {
    this.assertConfigured()
    try {
      const res = await this.docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          ExpressionAttributeValues: {
            ':pk': userPk(userId),
            ':prefix': 'BACKUP#',
          },
          Limit: limit,
          ScanIndexForward: false,
        }),
      )
      return (res.Items as DynamoBackupRecordItem[] | undefined) ?? []
    } catch (err) {
      throw classifyAwsError(err, 'DynamoDB listUserBackups')
    }
  }

  async putRecoveryRecord(
    item: Omit<DynamoRecoveryRecordItem, 'PK' | 'SK' | 'entityType'>,
  ): Promise<DynamoRecoveryRecordItem> {
    this.assertConfigured()
    const record: DynamoRecoveryRecordItem = {
      PK: userPk(item.userId),
      SK: recoverySk(item.recoveryId),
      entityType: 'RECOVERY',
      ...item,
    }
    try {
      await this.docClient.send(
        new PutCommand({
          TableName: this.tableName,
          Item: record,
          ConditionExpression: 'attribute_not_exists(PK) AND attribute_not_exists(SK)',
        }),
      )
      return record
    } catch (err) {
      const e = err as { name?: string }
      if (e?.name === 'ConditionalCheckFailedException') {
        return record
      }
      throw classifyAwsError(err, 'DynamoDB putRecoveryRecord')
    }
  }

  async listUserRecoveries(userId: string, limit = 100): Promise<DynamoRecoveryRecordItem[]> {
    this.assertConfigured()
    try {
      const res = await this.docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          ExpressionAttributeValues: {
            ':pk': userPk(userId),
            ':prefix': 'RECOVERY#',
          },
          Limit: limit,
          ScanIndexForward: false,
        }),
      )
      return (res.Items as DynamoRecoveryRecordItem[] | undefined) ?? []
    } catch (err) {
      throw classifyAwsError(err, 'DynamoDB listUserRecoveries')
    }
  }
}

export const dynamoMetadata = new DynamoMetadataService()
