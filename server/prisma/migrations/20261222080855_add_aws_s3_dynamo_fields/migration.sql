-- AlterTable
ALTER TABLE "files" ADD COLUMN     "dynamoSynced" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "s3BackupAt" TIMESTAMP(3),
ADD COLUMN     "s3BackupStatus" TEXT NOT NULL DEFAULT 'pending',
ADD COLUMN     "s3Bucket" TEXT,
ADD COLUMN     "s3ErrorMessage" TEXT,
ADD COLUMN     "s3ObjectKey" TEXT,
ADD COLUMN     "s3VersionId" TEXT,
ADD COLUMN     "storageProvider" TEXT NOT NULL DEFAULT 'local';
