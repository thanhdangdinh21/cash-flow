import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { resetDb } from './db';

interface ApiBody {
  id: string;
  accessToken: string;
  currencyCode: string;
  currentBalance: string;
  canChangeCurrency: boolean;
  currencies: { currencyCode: string; netWorth: number }[];
}

// Currency belongs to each wallet; there is no user-level currency.
describe('wallet currency', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let token: string;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();
    prisma = mod.get(PrismaService);
  });
  beforeEach(() => resetDb(prisma));
  afterAll(() => app.close());

  const signUp = async (currencyCode?: string) => {
    const res = await request(app.getHttpServer()).post('/auth/register').send({
      email: 'a@test.dev',
      name: 'Test',
      password: 'password1',
      currencyCode,
    });
    token = (res.body as ApiBody).accessToken;
    return res.status;
  };
  const send = async (
    method: 'get' | 'post' | 'patch' | 'delete',
    url: string,
    body?: object,
  ) => {
    const res = await request(app.getHttpServer())
      [method](url)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    return { status: res.status, body: res.body as ApiBody };
  };
  const wallet = async (body: object = {}) =>
    (
      await send('post', '/accounts', {
        name: 'Wallet',
        type: 'ASSET',
        currencyCode: 'USD',
        ...body,
      })
    ).body.id;
  const expense = (accountId: string) =>
    send('post', '/transactions', {
      transactionType: 'EXPENSE',
      amount: 10,
      date: '2026-01-15',
      accountId,
    });

  it('signup sets the currency of the first wallet', async () => {
    expect(await signUp('VND')).toBe(201);
    const accounts = await prisma.account.findMany();
    expect(accounts).toHaveLength(3);
    expect(accounts.every((a) => a.currencyCode === 'VND')).toBe(true);
  });

  it('defaults to USD, and rejects unknown currencies', async () => {
    expect(await signUp('NOPE')).toBe(400);
    expect(await signUp()).toBe(201);
    expect((await prisma.account.findFirstOrThrow()).currencyCode).toBe('USD');
    const create = { name: 'X', type: 'ASSET', currencyCode: 'NOPE' };
    expect((await send('post', '/accounts', create)).status).toBe(400);
  });

  it.each([
    ['ASSET', 500],
    ['LIABILITY', -500],
  ])(
    'changes an unused %s, keeping the number and a balanced ledger',
    async (type, netWorth) => {
      await signUp();
      const id = await wallet({ type, initialBalance: 500 });
      expect((await send('get', `/accounts/${id}`)).body).toMatchObject({
        canChangeCurrency: true,
      });

      const res = await send('patch', `/accounts/${id}`, {
        currencyCode: 'VND',
      });
      expect(res.status).toBe(200);
      const { body } = await send('get', `/accounts/${id}`);
      expect(body.currencyCode).toBe('VND');
      expect(Number(body.currentBalance)).toBe(500);

      const summary = await send('get', '/reports/net-worth-summary');
      expect(summary.body.currencies).toMatchObject([
        { currencyCode: 'VND', netWorth },
      ]);

      // Every account still equals the sum of its live entries, and both
      // sides of the opening balance are in the new currency
      const accounts = await prisma.account.findMany({
        include: { journalEntries: { where: { deletedAt: null } } },
      });
      const equity = accounts.filter((a) => a.type === 'EQUITY');
      expect(
        equity
          .map((a) => [a.currencyCode, Math.abs(Number(a.currentBalance))])
          .sort(),
      ).toEqual([
        ['USD', 0],
        ['VND', 500],
      ]);
      for (const a of accounts) {
        const sum = a.journalEntries.reduce((s, e) => s + Number(e.amount), 0);
        expect(sum).toBe(Math.abs(Number(a.currentBalance)));
      }
    },
  );

  it('is locked once there are transactions, and unlocks when they are deleted', async () => {
    await signUp();
    const id = await wallet({ initialBalance: 500 });
    const txn = (await expense(id)).body.id;

    expect((await send('get', `/accounts/${id}`)).body.canChangeCurrency).toBe(
      false,
    );
    const change = () =>
      send('patch', `/accounts/${id}`, { name: 'New', currencyCode: 'VND' });
    expect((await change()).status).toBe(400);
    // All or nothing: the name didn't change either
    expect(
      await prisma.account.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({ name: 'Wallet', currencyCode: 'USD' });
    // Sending the currency it already has is not a change
    expect(
      (await send('patch', `/accounts/${id}`, { currencyCode: 'USD' })).status,
    ).toBe(200);

    await send('delete', `/transactions/${txn}`);
    expect((await change()).status).toBe(200);
  });

  it('a transaction added at the same moment never ends up in two currencies', async () => {
    await signUp();
    for (let i = 0; i < 5; i++) {
      const id = await wallet();
      await Promise.all([
        expense(id),
        send('patch', `/accounts/${id}`, { currencyCode: 'VND' }),
      ]);
    }
    const txns = await prisma.transaction.findMany({
      include: { debitAccount: true, creditAccount: true },
    });
    expect(txns).toHaveLength(5);
    for (const t of txns)
      expect(t.debitAccount.currencyCode).toBe(t.creditAccount.currencyCode);
  });
});
