import type { CreateTransactionDto } from '../../src/transactions/application/dtos/create-transaction.dto';
import { AccountsModule } from '../../src/accounts/accounts.module';
import { CreateAccountUseCase } from '../../src/accounts/application/use-cases/create-account.use-case';
import { DeleteAccountUseCase } from '../../src/accounts/application/use-cases/delete-account.use-case';
import {
  ListContactLoansUseCase,
  ListContactsUseCase,
} from '../../src/contacts/application/use-cases/contact.use-cases';
import { ContactsModule } from '../../src/contacts/contacts.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { NetWorthService } from '../../src/reports/application/net-worth.service';
import { HomeReportUseCase } from '../../src/reports/application/use-cases/home-report.use-case';
import { NetWorthReportUseCase } from '../../src/reports/application/use-cases/net-worth-report.use-case';
import {
  CategoryTrendUseCase,
  SpendingByCategoryUseCase,
} from '../../src/reports/application/use-cases/spending-report.use-cases';
import { ReportsModule } from '../../src/reports/reports.module';
import { CreateTransactionUseCase } from '../../src/transactions/application/use-cases/create-transaction.use-case';
import { ListTransactionsUseCase } from '../../src/transactions/application/use-cases/query-transactions.use-cases';
import { TransactionsModule } from '../../src/transactions/transactions.module';
import { makeTestModule, resetDb, seedUser } from './db';

// Issue #9: amounts in different currencies are never added together.
describe('several currencies', () => {
  let prisma: PrismaService;
  let userId: string;
  let usd: string;
  let vnd: string;
  let get: <T>(type: new (...args: never[]) => T) => T;

  const today = new Date().toISOString().slice(0, 10);
  const post = (dto: Omit<CreateTransactionDto, 'date'>) =>
    get(CreateTransactionUseCase).execute(userId, { date: today, ...dto });

  beforeAll(async () => {
    const mod = await makeTestModule({
      imports: [
        AccountsModule,
        ContactsModule,
        ReportsModule,
        TransactionsModule,
      ],
    });
    get = (type) => mod.get(type, { strict: false });
    prisma = get(PrismaService);
  });
  beforeEach(async () => {
    await resetDb(prisma);
    // seedUser's cash wallet stays an empty USD account
    ({ userId } = await seedUser(prisma));
    const open = async (name: string, currencyCode: string, balance: number) =>
      (
        await get(CreateAccountUseCase).execute(userId, {
          name,
          type: 'ASSET',
          currencyCode,
          initialBalance: balance,
        })
      ).id;
    usd = await open('Bank', 'USD', 100);
    vnd = await open('Techcombank', 'VND', 5_000_000);
  });
  afterAll(() => prisma.$disconnect());

  it('reports net worth per currency, including loans', async () => {
    await post({
      transactionType: 'LOAN',
      accountId: vnd,
      amount: 1_000_000,
      loanDirection: 'LENT',
      contactName: 'Nam',
    });
    const { currencies } = await get(NetWorthService).summary(userId);
    expect(currencies).toEqual([
      {
        currencyCode: 'USD',
        assets: 100,
        liabilities: 0,
        inYourAccounts: 100,
        owedToYou: 0,
        youOwe: 0,
        netWorth: 100,
      },
      {
        currencyCode: 'VND',
        assets: 4_000_000,
        liabilities: 0,
        inYourAccounts: 4_000_000,
        owedToYou: 1_000_000,
        youOwe: 0,
        netWorth: 5_000_000,
      },
    ]);

    const report = await get(NetWorthReportUseCase).execute(userId);
    expect(
      report.currencies.map((c) => [
        c.currencyCode,
        c.current,
        c.series.at(-1)?.value,
        c.series[0].value,
      ]),
    ).toEqual([
      ['USD', 100, 100, 0],
      ['VND', 5_000_000, 5_000_000, 0],
    ]);
  });

  it('splits income, spending and category reports', async () => {
    const category = await prisma.category.create({
      data: {
        userId,
        name: 'Food',
        icon: 'x',
        accountType: 'EXPENSE',
        subCategories: { create: { name: 'Lunch' } },
      },
      include: { subCategories: true },
    });
    const subCategoryId = category.subCategories[0].id;
    await post({ transactionType: 'INCOME', accountId: usd, amount: 20 });
    await post({
      transactionType: 'EXPENSE',
      accountId: usd,
      amount: 10,
      subCategoryId,
    });
    await post({
      transactionType: 'EXPENSE',
      accountId: vnd,
      amount: 50_000,
      subCategoryId,
    });

    const home = await get(HomeReportUseCase).execute(userId);
    expect(home.currencies).toMatchObject([
      { currencyCode: 'USD', totalAssets: 110, monthIncome: 20, net: 10 },
      { currencyCode: 'VND', totalAssets: 4_950_000, monthSpent: 50_000 },
    ]);
    expect(home.currencies[1].weeks).toMatchObject([{ spent: 50_000 }]);

    const spending = await get(SpendingByCategoryUseCase).execute(userId, {});
    expect(spending.currencies).toMatchObject([
      { currencyCode: 'USD', total: 10, items: [{ name: 'Food', amount: 10 }] },
      {
        currencyCode: 'VND',
        total: 50_000,
        items: [{ name: 'Food', amount: 50_000 }],
      },
    ]);

    const trend = await get(CategoryTrendUseCase).execute(userId, category.id);
    expect(trend.currencies).toMatchObject([
      { currencyCode: 'USD', thisMonth: 10 },
      { currencyCode: 'VND', thisMonth: 50_000 },
    ]);
  });

  it('gives contacts one balance per currency, and loans their currency', async () => {
    const lend = (accountId: string, amount: number) =>
      post({
        transactionType: 'LOAN',
        accountId,
        amount,
        loanDirection: 'LENT',
        contactName: 'Nam',
      });
    const usdLoan = await lend(usd, 30);
    await lend(vnd, 200_000);
    await post({
      transactionType: 'LOAN',
      accountId: vnd,
      amount: 500_000,
      loanDirection: 'BORROWED',
      contactName: 'Nam',
    });

    const contact = async () => {
      const [nam] = await get(ListContactsUseCase).execute(userId);
      return {
        id: nam.id,
        balances: nam.balances.map((b) => [b.currencyCode, Number(b.amount)]),
      };
    };
    expect((await contact()).balances).toEqual([
      ['USD', 30],
      ['VND', -300_000],
    ]);

    await post({
      transactionType: 'LOAN',
      accountId: usd,
      amount: 30,
      loanId: usdLoan!.loanId!,
    });
    const { id, balances } = await contact();
    expect(balances).toEqual([['VND', -300_000]]);

    const loans = await get(ListContactLoansUseCase).execute(userId, id);
    expect(loans.map((l) => l.currencyCode).sort()).toEqual([
      'USD',
      'VND',
      'VND',
    ]);
  });

  it('puts the account currency on transactions', async () => {
    await post({ transactionType: 'EXPENSE', accountId: vnd, amount: 1_000 });
    const { items } = await get(ListTransactionsUseCase).execute(userId, {
      accountId: vnd,
    });
    expect(items[0].debitAccount.currencyCode).toBe('VND');
  });

  it('leaves out a currency with nothing in it, unless it is the only one', async () => {
    await get(DeleteAccountUseCase).execute(userId, usd);
    const codes = async () =>
      (await get(NetWorthService).summary(userId)).currencies.map(
        (c) => c.currencyCode,
      );
    expect(await codes()).toEqual(['VND']);
    await get(DeleteAccountUseCase).execute(userId, vnd);
    expect(await codes()).toEqual(['USD']);
  });
});
