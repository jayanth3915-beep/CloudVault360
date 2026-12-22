# CloudVault 360 — Existing EC2 Instance Deployment Guide

Exact sequential deployment guide for your **existing** AWS infrastructure:

- **AWS Region**: `ap-south-1` (Mumbai)
- **EC2 IAM Role**: `CloudVault360-EC2-Role` (already attached)
- **S3 Bucket**: `cloudvault360-kanyarasi` (private, versioning enabled)
- **DynamoDB Table**: `CloudVault360Metadata` (`PK` String, `SK` String)
- **Database**: PostgreSQL + Prisma (additive migrations only — zero data loss)
- **Backend Entrypoint**: `dist/server.js` (Node.js `>= 22 LTS`, ESM, managed by PM2 via `ecosystem.config.cjs`)

> Do **not** create duplicate S3 buckets, DynamoDB tables, or EC2 instances. Do **not** add `AWS_ACCESS_KEY_ID` or `AWS_SECRET_ACCESS_KEY` to `server/.env` on EC2 — the AWS SDK v3 default credential provider chain authenticates automatically via `CloudVault360-EC2-Role`.

---

## Step 1 — Confirm Node.js & PM2 on EC2

SSH into your existing EC2 instance:

```bash
ssh -i /path/to/your-key.pem ubuntu@YOUR_EC2_PUBLIC_IP
node -v   # Required: v22.x LTS (v20.x+ supported; project developed & tested on v24.13.0)
pm2 -v
```

If Node.js 22 or PM2 is missing (Ubuntu 24.04):

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pm2
```

---

## Step 2 — Bring Latest Code to EC2 (Without Overwriting Data or `.env`)

Replace `/opt/cloudvault360` with the actual project directory on your EC2 instance.

### Option A: If your EC2 directory is a Git clone
```bash
cd /opt/cloudvault360
git status          # Confirm server/.env and server/storage are untracked
git pull origin main
```

### Option B: If deploying directly from Windows (this local folder is not currently a Git repo)
Run this from Windows PowerShell **excluding** `node_modules`, `.env`, `.env.local`, `storage`, and `dist`:

```powershell
tar --exclude="node_modules" --exclude="server/node_modules" --exclude="server/.env" --exclude=".env.local" --exclude="server/storage" --exclude="dist" --exclude="server/dist" -czf cloudvault360-deploy.tar.gz .
scp -i "C:\path\to\your-key.pem" cloudvault360-deploy.tar.gz ubuntu@YOUR_EC2_PUBLIC_IP:/tmp/
```

Then on EC2 (preserves existing `server/.env`, `server/storage`, and PostgreSQL database):

```bash
mkdir -p /opt/cloudvault360
tar -xzf /tmp/cloudvault360-deploy.tar.gz -C /opt/cloudvault360
rm /tmp/cloudvault360-deploy.tar.gz
```

---

## Step 3 — Verify `server/.env` (Keep Existing Secrets, Zero AWS Keys)

Edit `/opt/cloudvault360/server/.env` and ensure these values are present (do **not** overwrite your existing `DATABASE_URL`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, or `GOOGLE_CLIENT_SECRET`):

```env
PORT=4000
NODE_ENV=production
CLIENT_ORIGIN=https://your-frontend-domain.com

DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/cloudvault360?schema=public"
JWT_SECRET="<your-existing-or-strong-random-secret>"
JWT_EXPIRES_IN="7d"
TOKEN_ENCRYPTION_KEY="<64-hex-char-random-key>"

AWS_REGION=ap-south-1
AWS_S3_BUCKET=cloudvault360-kanyarasi
# Leave empty for keys: users/{userId}/files/{fileId}/{filename}
# (Set AWS_S3_PREFIX=cloudvault360 ONLY if your IAM policy scopes to cloudvault360/users/*)
AWS_S3_PREFIX=
AWS_S3_VERSIONING_ENABLED=true
AWS_S3_SSE=AES256
AWS_DYNAMODB_TABLE=CloudVault360Metadata
AWS_PRESIGNED_URL_TTL_SEC=900

# Optional Google Drive secondary backup (update redirect URI for production domain)
GOOGLE_CLIENT_ID="<your-existing-google-client-id>"
GOOGLE_CLIENT_SECRET="<your-existing-google-client-secret>"
GOOGLE_DRIVE_REDIRECT_URI="https://api.your-domain.com/api/integrations/google-drive/callback"
```

Verify you have **no** `AWS_ACCESS_KEY_ID` or `AWS_SECRET_ACCESS_KEY` entries in `server/.env` (so `CloudVault360-EC2-Role` is used).

---

## Step 4 — Install Dependencies, Run Safe Migrations & Build

Run **`npm ci`** (do **not** pass `--omit=dev`, because `typescript`, `prisma`, and `tsx` are required for building and running `scripts/test-aws-real.ts`):

```bash
cd /opt/cloudvault360/server
npm ci
npx prisma migrate status
npx prisma migrate deploy
npm run build
mkdir -p logs
```

> **Data safety**: All 4 migrations in `server/prisma/migrations/` were verified to contain **zero** `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or `DELETE FROM` statements. `prisma migrate deploy` only applies missing additive migrations and never resets your database.

---

## Step 5 — Run Real AWS Integration Verification on EC2

This script runs **zero mocks** against `cloudvault360-kanyarasi` and `CloudVault360Metadata` using `CloudVault360-EC2-Role`, then cleans up its own temporary smoke-test object and metadata rows:

```bash
cd /opt/cloudvault360/server
npx tsx scripts/test-aws-real.ts
```

Confirm it ends with:
`ALL REAL AWS S3 + DYNAMODB INTEGRATION TESTS PASSED!`

---

## Step 6 — Start or Reload Backend with PM2

`server/ecosystem.config.cjs` uses `.cjs` (required because `server/package.json` is `"type": "module"`), runs `instances: 1` / `exec_mode: 'fork'` (prevents duplicate background worker loops), `kill_timeout: 10000` (graceful shutdown), and `max_memory_restart: '512M'`:

```bash
cd /opt/cloudvault360/server
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save
pm2 status
pm2 logs cloudvault360-api --lines 40 --nostream
```

*(First time on a fresh EC2 reboot setup only: run `pm2 startup` and execute the `sudo` command PM2 prints.)*

Confirm startup logs show:
```text
INFO CloudVault 360 API listening on http://localhost:4000
INFO Primary storage: Amazon S3
INFO DynamoDB metadata configured: true
INFO Google Drive OAuth configured: true
INFO Automatic Google Drive backup worker started.
```

---

## Step 7 — Verify API Health & Authenticated AWS Status

### 7a. Unauthenticated Health Check
```bash
curl -sS http://127.0.0.1:4000/api/health
```
Expected:
```json
{"status":"ok","database":"connected","storage":"amazon_s3","aws":{"s3Configured":true,"dynamoConfigured":true},"timestamp":"..."}
```

### 7b. Authenticated Deep AWS Readiness Check (`HeadBucket` + `GetBucketVersioning` + `DescribeTable`)
Replace `<EMAIL>` and `<PASSWORD>` with an existing user account (use `-sS`, never paste tokens into shared logs):

```bash
TOKEN=$(curl -sS -X POST http://127.0.0.1:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"<EMAIL>","password":"<PASSWORD>"}' | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.token ?? '');")

curl -sS -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:4000/api/aws/status?check=true"
```

Expected:
- `"configured": true`
- `"s3Configured": true`, `"s3Health": { "reachable": true, "versioningStatus": "Enabled" }`
- `"dynamoConfigured": true`, `"dynamoHealth": { "reachable": true, "status": "ACTIVE" }`

---

## Step 8 — HTTPS Reverse Proxy (Nginx + Certbot, if not already configured)

Ensure `proxy_buffering off;` is enabled so SSE real-time updates flow without stalling:

```nginx
server {
    server_name api.your-domain.com;
    client_max_body_size 60M;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_read_timeout 3600s;
    }
}
```

```bash
sudo nginx -t
sudo systemctl reload nginx
```

---

## Troubleshooting

- **`CredentialsProviderError`**: Verify `CloudVault360-EC2-Role` is attached to the EC2 instance and IMDSv2 hop limit is `>= 1`.
- **`AccessDenied` on S3 `PutObject`**: If your IAM policy restricts to `arn:aws:s3:::cloudvault360-kanyarasi/cloudvault360/users/*` instead of `users/*`, set `AWS_S3_PREFIX=cloudvault360` in `server/.env` and run `pm2 restart cloudvault360-api --update-env`.
- **`ResourceNotFoundException` on DynamoDB**: Confirm `AWS_DYNAMODB_TABLE=CloudVault360Metadata` and `AWS_REGION=ap-south-1`.
- **PM2 restarts repeatedly**: Inspect `pm2 logs cloudvault360-api --err --lines 50 --nostream`. Usually caused by a missing `server/.env` variable (`DATABASE_URL` or `JWT_SECRET`).
