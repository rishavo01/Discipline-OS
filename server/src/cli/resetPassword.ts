import 'dotenv/config';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../lib/crypto.js';

async function main() {
  const prisma = new PrismaClient();
  const rl = readline.createInterface({ input, output });

  try {
    const emailArg = process.argv[2] || process.env.OWNER_EMAIL;
    const email = (
      emailArg || (await rl.question('Account email to reset: '))
    )
      .trim()
      .toLowerCase();

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new Error(`No user found for ${email}`);
    }

    const newPassword =
      process.env.NEW_PASSWORD ||
      (await rl.question('New password (min 12 chars): '));

    if (!newPassword || newPassword.length < 12) {
      throw new Error('Password must be at least 12 characters long.');
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
      prisma.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    console.log(`Password updated and all active sessions revoked for ${email}.`);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
