# CloudVault 360 — AWS IAM Policy & Security Guide

CloudVault 360 uses the **AWS SDK v3 default credential provider chain** (`@aws-sdk/client-s3`, `@aws-sdk/client-dynamodb`). No AWS access keys are hardcoded in source code or placed in frontend `.env.local`.

## Recommended Production Model: EC2 IAM Instance Role

1. Open **AWS Console → IAM → Roles → Create role**.
2. Select **AWS service → EC2**.
3. Attach a customer-managed least-privilege policy using the JSON below (replace `ACCOUNT_ID`, `REGION`, `YOUR_BUCKET_NAME`, and `CloudVault360Metadata`).
4. Attach the role to your EC2 instance (**EC2 → Instances → Actions → Security → Modify IAM role**).
5. Ensure **IMDSv2** (`HttpTokens: required`) is enforced on the EC2 instance.

## Least-Privilege IAM Policy JSON

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CloudVaultS3BucketChecks",
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket",
        "s3:ListBucketVersions",
        "s3:GetBucketVersioning",
        "s3:GetBucketLocation"
      ],
      "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME"
    },
    {
      "Sid": "CloudVaultS3UserObjects",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:GetObjectVersion",
        "s3:DeleteObject",
        "s3:DeleteObjectVersion",
        "s3:AbortMultipartUpload",
        "s3:ListMultipartUploadParts"
      ],
      "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/cloudvault360/users/*"
    },
    {
      "Sid": "CloudVaultDynamoDBMetadata",
      "Effect": "Allow",
      "Action": [
        "dynamodb:DescribeTable",
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query"
      ],
      "Resource": "arn:aws:dynamodb:REGION:ACCOUNT_ID:table/CloudVault360Metadata"
    }
  ]
}
```

### Optional: AWS KMS Encryption Policy Statement

If you configure `AWS_S3_SSE=aws:kms` and `AWS_S3_KMS_KEY_ID`, also grant:

```json
{
  "Sid": "CloudVaultKMS",
  "Effect": "Allow",
  "Action": [
    "kms:Encrypt",
    "kms:Decrypt",
    "kms:GenerateDataKey"
  ],
  "Resource": "arn:aws:kms:REGION:ACCOUNT_ID:key/YOUR_KMS_KEY_ID"
}
```

## Security Requirements

- **Private S3 Bucket**: Enable **Block all public access** (all 4 settings ON).
- **S3 Versioning**: Enable **Bucket Versioning** so deleted or overwritten objects can be restored.
- **No Root Credentials**: Never create or deploy root access keys.
- **No Table Scans**: The policy intentionally omits `dynamodb:Scan` because all CloudVault 360 queries use `PK = USER#{userId}`.
- **No Wildcard Secrets**: Never commit `.env` or AWS credentials to Git.
- **Local Development**: Configure a least-privilege IAM developer user via `aws configure` (stored outside the repository in `~/.aws/credentials`).
