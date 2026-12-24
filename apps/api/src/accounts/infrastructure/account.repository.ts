import { Injectable } from '@nestjs/common';
import { lockUserLedger } from '../../prisma/lock-user-ledger';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  IAccountRepository,
  CreateAccountWithHoldingsData,
  UpdateAccountData,
} from '../domain/account.repository.interface';
import type { AccountEntity } from '../domain/account.entity';
import { changeAccountCurrency } from './account-currency';
import { postOpeningBalance, takesOpeningBalance } from './opening-balance';

@Injectable()
export class AccountRepository implements IAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAllActiveByOwner(ownerId: string): Promise<AccountEntity[]> {
    return this.prisma.account.findMany({
      // System accounts (General income/expense, loan Receivables/Payables)
      // are bookkeeping plumbing — never shown in the user's account list
      where: { ownerId, isActive: true, deletedAt: null, isSystem: false },
      include: { holdings: { where: { deletedAt: null } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<AccountEntity | null> {
    return this.prisma.account.findFirst({
      where: { id, deletedAt: null },
    });
  }

  async create(data: CreateAccountWithHoldingsData): Promise<AccountEntity> {
    return this.prisma.$transaction(async (tx) => {
      await lockUserLedger(tx, data.ownerId);
      const account = await tx.account.create({
        data: {
          ownerId: data.ownerId,
          name: data.name,
          type: data.type,
          currencyCode: data.currencyCode,
          initialBalance: data.initialBalance ?? 0,
          isDefault: data.isDefault ?? false,
        },
      });
      await tx.accountUser.create({
        data: { accountId: account.id, userId: data.ownerId, role: 'OWNER' },
      });
      // The starting balance is a real journal entry against the hidden
      // "Opening balances" account, so current_balance always matches the
      // journal (issue #7).
      const opening = data.initialBalance ?? 0;
      if (opening > 0 && takesOpeningBalance(account.type)) {
        await postOpeningBalance(tx, account, opening);
      }
      if (data.holdings?.length) {
        await tx.holding.createMany({
          data: data.holdings.map((h) => ({
            accountId: account.id,
            name: h.name,
            unitName: h.unitName,
          })),
        });
      }
      return tx.account.findUnique({
        where: { id: account.id },
        include: { holdings: { where: { deletedAt: null } } },
      }) as Promise<AccountEntity>;
    });
  }

  update(
    id: string,
    { name, currencyCode }: UpdateAccountData,
  ): Promise<AccountEntity> {
    return this.prisma.$transaction(async (tx) => {
      if (currencyCode) await changeAccountCurrency(tx, id, currencyCode);
      return tx.account.update({ where: { id }, data: { name } });
    });
  }

  async softDelete(id: string): Promise<void> {
    await this.prisma.account.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
  }
}
