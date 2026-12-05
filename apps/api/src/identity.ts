import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import type { PrismaClient } from './generated/prisma/client.js';

export function createIdentity(
  db: PrismaClient,
  secret: string,
  baseURL: string,
  trustedOrigins: string[],
  provisionRole:
    'administrator' | 'cashier' | 'pos' | 'control' | 'stock' = 'administrator',
) {
  if (secret.length < 32)
    throw new Error('AUTH_SECRET debe tener al menos 32 caracteres.');
  return betterAuth({
    database: prismaAdapter(db, { provider: 'postgresql', transaction: true }),
    secret,
    baseURL,
    trustedOrigins,
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
    user: {
      additionalFields: {
        role: { type: 'string', defaultValue: provisionRole, input: false },
      },
    },
    session: { expiresIn: 60 * 60 * 8 },
    rateLimit: { enabled: true },
  });
}
