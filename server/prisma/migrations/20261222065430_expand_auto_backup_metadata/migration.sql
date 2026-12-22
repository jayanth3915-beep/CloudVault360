-- AlterTable
ALTER TABLE "auto_backup_jobs" ADD COLUMN     "backupSizeBytes" BIGINT,
ADD COLUMN     "cloudFolderId" TEXT,
ADD COLUMN     "originalFilename" TEXT;
