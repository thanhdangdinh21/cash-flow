import type { Prisma } from '@prisma/client';

/**
 * A loan has no currency column: it is the currency of the transaction that
 * opened it. Include this, then read it with `loanCurrency`.
 */
export const LOAN_ORIGIN_INCLUDE = {
  transactions: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' },
    take: 1,
    select: { debitAccount: { select: { currencyCode: true } } },
  },
} satisfies Prisma.LoanInclude;

export function loanCurrency(loan: {
  transactions: { debitAccount: { currencyCode: string } }[];
}): string | null {
  return loan.transactions[0]?.debitAccount.currencyCode ?? null;
}
