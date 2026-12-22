// Development-only seed script. Run manually with `npm run prisma:seed`.
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { initializeNewUserRecords, recomputeStorageUsage } from '../src/lib/vaultHelpers.js'

const prisma = new PrismaClient()

async function main() {
  const email = 'dev@cloudvault360.local'
  const existing = await prisma.user.findUnique({ where: { email } })

  if (existing) {
    console.log(`Dev account already exists: ${email}`)
    return
  }

  const passwordHash = await bcrypt.hash('CloudVault2026!', 12)
  const user = await prisma.user.create({
    data: {
      fullName: 'CloudVault Developer',
      email,
      passwordHash,
      workspaceName: 'Development Vault',
      role: 'Owner',
      plan: 'Personal',
      emailVerified: true,
      avatarInitials: 'CD',
    },
  })

  await initializeNewUserRecords(user.id)
  await recomputeStorageUsage(user.id)

  await prisma.backupJob.create({
    data: {
      userId: user.id,
      label: 'Daily Incremental Backup',
      frequency: 'daily',
      timeOfDay: '02:00',
      retentionDays: 90,
      enabled: true,
      includePaths: ['/'],
      nextRunAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  })

  console.log('Seeded development user:', email)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
