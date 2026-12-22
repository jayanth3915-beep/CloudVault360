/**
 * Opt-in DynamoDB table initializer for CloudVault 360.
 * Run manually once AWS credentials / IAM permissions and AWS_REGION + AWS_DYNAMODB_TABLE are set:
 *   cd server && npx tsx scripts/init-dynamodb.ts
 */
import {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
} from '@aws-sdk/client-dynamodb'
import { env } from '../src/config/env.js'

async function main() {
  if (!env.AWS_REGION || !env.AWS_DYNAMODB_TABLE) {
    console.error('Set AWS_REGION and AWS_DYNAMODB_TABLE in server/.env before running this script.')
    process.exit(1)
  }

  const client = new DynamoDBClient({ region: env.AWS_REGION })
  try {
    const existing = await client.send(new DescribeTableCommand({ TableName: env.AWS_DYNAMODB_TABLE }))
    console.log(
      `DynamoDB table "${env.AWS_DYNAMODB_TABLE}" already exists (status: ${existing.Table?.TableStatus}).`,
    )
    return
  } catch (err) {
    const e = err as { name?: string }
    if (e.name !== 'ResourceNotFoundException') {
      throw err
    }
  }

  console.log(`Creating DynamoDB table "${env.AWS_DYNAMODB_TABLE}" in ${env.AWS_REGION}...`)
  await client.send(
    new CreateTableCommand({
      TableName: env.AWS_DYNAMODB_TABLE,
      AttributeDefinitions: [
        { AttributeName: 'PK', AttributeType: 'S' },
        { AttributeName: 'SK', AttributeType: 'S' },
      ],
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    }),
  )
  console.log(`Created "${env.AWS_DYNAMODB_TABLE}" successfully.`)
}

main().catch((err) => {
  console.error('Failed to initialize DynamoDB table:', err instanceof Error ? err.message : err)
  process.exit(1)
})
