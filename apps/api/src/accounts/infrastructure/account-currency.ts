import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { lockUserLedger } from '../../prisma/lock-user-ledger';
import { balanceDelta } from '../../transactions/application/balance.helpers';
import { postOpeningBalance } from './opening-balance';

/** Whether the account has any transaction besides its opening balance. */
export async function hasTransactions(
  db: Prisma.TransactionClient,
  accountId: string,
): Promise<boolean> {
  const entry = await db.journalEntry.findFirst({
    where: {
      accountId,
      deletedAt: null,
      transaction: { transactionType: { not: 'OPENING_BALANCE' } },
    },
    select: { id: true },
  });
  return entry !== null;
}

/**
 * Changes which currency an account is in. It corrects a wrong choice, it does
 * not convert: a balance of 500 stays 500. That is only safe while the account
 * has no transactions, whose amounts (and the other account in each) are
 * already in the old currency.
 *
 * The opening balance is posted again, because its other side is an
 * "Opening balances" account that exists once per currency.
 */
export async function changeAccountCurrency(
  tx: Prisma.TransactionClient,
  accountId: string,
  currencyCode: string,
): Promise<void> {
  const { ownerId } = await tx.account.findUniqueOrThrow({
    where: { id: accountId },
    select: { ownerId: true },
  });
  await lockUserLedger(tx, ownerId);
  const account = await tx.account.findUniqueOrThrow({
    where: { id: accountId },
  });
  if (account.currencyCode === currencyCode) return;
  if (await hasTransactions(tx, accountId)) {
    throw new BadRequestException(
      "Currency can't be changed after the account has transactions",
    );
  }

  const openings = await tx.transaction.findMany({
    where: {
      transactionType: 'OPENING_BALANCE',
      deletedAt: null,
      OR: [{ debitAccountId: accountId }, { creditAccountId: accountId }],
    },
    include: { journalEntries: { include: { account: true } } },
  });
  const now = new Date();
  for (const opening of openings) {
    for (const entry of opening.journalEntries) {
      await tx.account.update({
        where: { id: entry.accountId },
        data: {
          currentBalance: {
            decrement: balanceDelta(
              entry.account.type,
              entry.type,
              Number(entry.amount),
            ),
          },
        },
      });
    }
    await tx.journalEntry.updateMany({
      where: { transactionId: opening.id },
      data: { deletedAt: now },
    });
    await tx.transaction.update({
      where: { id: opening.id },
      data: { deletedAt: now },
    });
  }

  const updated = await tx.account.update({
    where: { id: accountId },
    data: { currencyCode },
  });
  for (const opening of openings) {
    await postOpeningBalance(tx, updated, Number(opening.amount));
  }
}
