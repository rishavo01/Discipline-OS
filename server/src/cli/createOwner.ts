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
      emailArg || (await rl.question('Owner email: '))
    )
      .trim()
      .toLowerCase();

    if (!email || !email.includes('@')) {
      throw new Error('A valid email address is required.');
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      console.error(`Account already exists for ${email}. Use admin:reset-password if needed.`);
      process.exit(1);
    }

    const password =
      process.env.OWNER_PASSWORD ||
      (await rl.question('Owner password (min 12 chars): '));

    if (!password || password.length < 12) {
      throw new Error('Password must be at least 12 characters long.');
    }

    const passwordHash = await hashPassword(password);
    const created = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: 'owner',
        isActive: true,
      },
    });

    console.log(`Owner account created cleanly: ${created.email} (id: ${created.id})`);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
