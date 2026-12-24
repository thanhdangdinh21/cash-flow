import { Injectable, NotFoundException } from '@nestjs/common';
import type { LoanStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { LOAN_ORIGIN_INCLUDE, loanCurrency } from '../loan-currency';

@Injectable()
export class ListContactsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * `balances` has one entry per currency still owed: > 0 they owe you, < 0 you
   * owe them, empty = settled. It comes from the open loans, because the
   * `contact.balance` column adds all currencies into one number.
   */
  async execute(userId: string) {
    const contacts = await this.prisma.contact.findMany({
      where: { userId, deletedAt: null },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        loans: {
          where: { deletedAt: null, status: 'ACTIVE' },
          orderBy: { createdAt: 'asc' },
          include: LOAN_ORIGIN_INCLUDE,
        },
      },
    });
    return contacts.map(({ id, name, loans }) => {
      const byCurrency = new Map<string, Prisma.Decimal>();
      for (const loan of loans) {
        const currency = loanCurrency(loan);
        if (!currency) continue;
        const signed =
          loan.direction === 'LENT'
            ? loan.remainingAmount
            : loan.remainingAmount.negated();
        byCurrency.set(
          currency,
          byCurrency.get(currency)?.plus(signed) ?? signed,
        );
      }
      const balances = [...byCurrency]
        .filter(([, amount]) => !amount.isZero())
        .map(([currencyCode, amount]) => ({ currencyCode, amount }));
      return { id, name, balances };
    });
  }
}

// Find-or-create by name among the user's active contacts (soft-delete safe).
// Used directly by the transactions module when a LOAN transaction carries
// contactName instead of contactId. Accepts an optional transaction client so
// it can participate in the caller's prisma.$transaction.
@Injectable()
export class FindOrCreateContactUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string, name: string, tx?: Prisma.TransactionClient) {
    const db = tx ?? this.prisma;
    const trimmed = name.trim();
    const existing = await db.contact.findFirst({
      where: {
        userId,
        deletedAt: null,
        name: { equals: trimmed, mode: 'insensitive' },
      },
    });
    if (existing) return existing;
    return db.contact.create({ data: { userId, name: trimmed } });
  }
}

@Injectable()
export class ListContactLoansUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string, contactId: string, status?: LoanStatus) {
    const contact = await this.prisma.contact.findFirst({
      where: { id: contactId, userId, deletedAt: null },
    });
    if (!contact) throw new NotFoundException('Contact not found');
    const loans = await this.prisma.loan.findMany({
      where: { contactId, userId, deletedAt: null, ...(status && { status }) },
      orderBy: { date: 'desc' },
      include: LOAN_ORIGIN_INCLUDE,
    });
    return loans.map(({ transactions, ...loan }) => ({
      ...loan,
      currencyCode: loanCurrency({ transactions }),
    }));
  }
}
