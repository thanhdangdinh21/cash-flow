import type { Prisma } from '@prisma/client';

/**
 * Makes ledger writes for one user run one at a time. Call it first inside the
 * Prisma transaction, before reading any balance, loan, holding or deletedAt:
 * a second request (e.g. a double-tapped Delete) then waits here and sees the
 * first one's result instead of applying the same change twice.
 *
 * NO KEY UPDATE, not UPDATE: plain inserts that reference the user (foreign
 * keys) don't have to wait. Released when the transaction ends.
 */
export async function lockUserLedger(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR NO KEY UPDATE`;
}
