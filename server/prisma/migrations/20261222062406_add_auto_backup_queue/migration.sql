-- AlterTable
ALTER TABLE "connected_service_configs" ADD COLUMN     "driveFolderId" TEXT,
ADD COLUMN     "encryptedAccessToken" TEXT,
ADD COLUMN     "encryptedRefreshToken" TEXT,
ADD COLUMN     "tokenExpiresAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "auto_backup_jobs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'google_drive',
    "cloudFileId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "maxRetries" INTEGER NOT NULL DEFAULT 5,
    "nextRunAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastBackupAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "backupLocation" TEXT NOT NULL DEFAULT 'CloudVault 360 Backups',
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auto_backup_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "auto_backup_jobs_idempotencyKey_key" ON "auto_backup_jobs"("idempotencyKey");

-- CreateIndex
CREATE INDEX "auto_backup_jobs_status_nextRunAt_idx" ON "auto_backup_jobs"("status", "nextRunAt");

-- CreateIndex
CREATE INDEX "auto_backup_jobs_userId_status_idx" ON "auto_backup_jobs"("userId", "status");

-- CreateIndex
CREATE INDEX "auto_backup_jobs_fileId_idx" ON "auto_backup_jobs"("fileId");

-- AddForeignKey
ALTER TABLE "auto_backup_jobs" ADD CONSTRAINT "auto_backup_jobs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_backup_jobs" ADD CONSTRAINT "auto_backup_jobs_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "files"("id") ON DELETE CASCADE ON UPDATE CASCADE;
