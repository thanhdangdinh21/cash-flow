import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { SeedDefaultCategoriesUseCase } from '../../src/categories/application/use-cases/seed-default-categories.use-case';
import { PrismaService } from '../../src/prisma/prisma.service';
import { resetDb } from './db';

const DATE = '2026-01-15';
type Body = Record<string, unknown>;
// Every response field these tests read; each response has only some of them.
interface ApiBody {
  id: string;
  accessToken: string;
  loanId: string;
  holdings: { id: string }[];
  currencies: { series: { value: number }[] }[];
  notificationsOn: boolean;
}

// Through HTTP on purpose: these guard what a real client can send.
describe('ledger integrity', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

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

  const signUp = (email: string) =>
    request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, name: 'Test', password: 'password1' });

  async function client(email = 'a@test.dev') {
    const token = ((await signUp(email)).body as ApiBody).accessToken;
    const send = async (
      method: 'get' | 'post' | 'patch' | 'delete',
      url: string,
      body?: Body,
    ) => {
      const res = await request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${token}`)
        .send(body);
      return { status: res.status, body: res.body as ApiBody };
    };
    return {
      send,
      account: async (body: Body) =>
        (
          await send('post', '/accounts', {
            type: 'ASSET',
            currencyCode: 'USD',
            initialBalance: 1000,
            ...body,
          })
        ).body,
      txn: (body: Body) =>
        send('post', '/transactions', { date: DATE, ...body }),
    };
  }

  const balance = async (id: string) =>
    Number(
      (await prisma.account.findUniqueOrThrow({ where: { id } }))
        .currentBalance,
    );
  const count = (statuses: number[], status: number) =>
    statuses.filter((s) => s === status).length;

  it("rejects another user's subcategory", async () => {
    const alice = await client('alice@test.dev');
    const bob = await client('bob@test.dev');
    const category = (
      await alice.send('post', '/categories', { name: 'Private', icon: 'x' })
    ).body;
    const sub = (
      await alice.send('post', `/categories/${category.id}/sub-categories`, {
        name: 'Secret',
      })
    ).body;
    const wallet = await bob.account({ name: 'Bob' });
    const expense = {
      transactionType: 'EXPENSE',
      amount: 1,
      subCategoryId: sub.id,
    };

    const res = await bob.txn({ ...expense, accountId: wallet.id });
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('Private');
    expect(await balance(wallet.id)).toBe(1000);

    const own = await alice.account({ name: 'Alice' });
    expect((await alice.txn({ ...expense, accountId: own.id })).status).toBe(
      201,
    );
  });

  it('simultaneous deletes reverse a transaction once', async () => {
    const c = await client();
    const wallet = await c.account({ name: 'Wallet' });
    const { body } = await c.txn({
      transactionType: 'EXPENSE',
      amount: 100,
      accountId: wallet.id,
    });
    const res = await Promise.all(
      [1, 2, 3, 4].map(() => c.send('delete', `/transactions/${body.id}`)),
    );
    expect(
      count(
        res.map((r) => r.status),
        204,
      ),
    ).toBe(1);
    expect(await balance(wallet.id)).toBe(1000);
  });

  it('simultaneous settlements cannot overpay a loan', async () => {
    const c = await client();
    const wallet = await c.account({ name: 'Wallet' });
    const { body } = await c.txn({
      transactionType: 'LOAN',
      amount: 100,
      accountId: wallet.id,
      loanDirection: 'LENT',
      contactName: 'Nam',
    });
    const res = await Promise.all(
      [1, 2, 3, 4].map(() =>
        c.txn({
          transactionType: 'LOAN',
          amount: 100,
          accountId: wallet.id,
          loanId: body.loanId,
        }),
      ),
    );
    expect(
      count(
        res.map((r) => r.status),
        201,
      ),
    ).toBe(1);
    const loan = await prisma.loan.findFirstOrThrow();
    expect(Number(loan.remainingAmount)).toBe(0);
    expect(await balance(wallet.id)).toBe(1000);
  });

  it("only settles a loan in the loan's own currency", async () => {
    const c = await client();
    const usd = await c.account({ name: 'USD' });
    const vnd = await c.account({ name: 'VND', currencyCode: 'VND' });
    for (const loanDirection of ['LENT', 'BORROWED']) {
      const { body } = await c.txn({
        transactionType: 'LOAN',
        amount: 100,
        accountId: usd.id,
        loanDirection,
        contactName: 'Nam',
      });
      const settle = {
        transactionType: 'LOAN',
        amount: 100,
        loanId: body.loanId,
      };
      expect((await c.txn({ ...settle, accountId: vnd.id })).status).toBe(400);
      expect((await c.txn({ ...settle, accountId: usd.id })).status).toBe(201);
    }
    expect(await balance(vnd.id)).toBe(1000);
  });

  it('cannot sell more than is held, or delete a purchase already sold', async () => {
    const c = await client();
    const cash = await c.account({ name: 'Cash' });
    const gold = await c.account({
      name: 'Gold',
      initialBalance: 0,
      holdings: [{ name: 'Gold', unitName: 'gram' }],
    });
    const holdingId = gold.holdings[0].id;
    const trade = (from: string, to: string, quantity: number) =>
      c.txn({
        transactionType: 'TRANSFER',
        amount: 100,
        accountId: from,
        counterAccountId: to,
        holdingId,
        quantity,
      });

    const buy = await trade(cash.id, gold.id, 2);
    expect(buy.status).toBe(201);
    expect((await trade(gold.id, cash.id, 2.5)).status).toBe(400);
    const sell = await trade(gold.id, cash.id, 2);
    expect(sell.status).toBe(201);

    const remove = (id: string) => c.send('delete', `/transactions/${id}`);
    expect((await remove(buy.body.id)).status).toBe(400);
    expect((await remove(sell.body.id)).status).toBe(204);
    expect((await remove(buy.body.id)).status).toBe(204);
    const holding = await prisma.holding.findFirstOrThrow();
    expect(Number(holding.currentQuantity)).toBe(0);
  });

  it('deleting an account does not push past net worth negative', async () => {
    const c = await client();
    await c.account({ name: 'Kept' });
    const gone = await c.account({ name: 'Gone', initialBalance: 500 });
    await c.send('delete', `/accounts/${gone.id}`);
    const { body } = await c.send('get', '/reports/net-worth');
    expect(body.currencies[0].series.map((p) => p.value)).toEqual([
      0, 0, 0, 0, 0, 1000,
    ]);
  });

  describe('signup', () => {
    it('leaves no user behind when seeding fails', async () => {
      const spy = jest
        .spyOn(app.get(SeedDefaultCategoriesUseCase), 'execute')
        .mockRejectedValueOnce(new Error('database went away'));
      expect((await signUp('a@test.dev')).status).toBe(500);
      spy.mockRestore();
      expect(await prisma.user.count()).toBe(0);
      expect(await prisma.account.count()).toBe(0);
      expect((await signUp('a@test.dev')).status).toBe(201);
    });

    it('treats emails as case-insensitive', async () => {
      expect((await signUp('Me@Test.dev')).status).toBe(201);
      expect((await signUp('me@test.dev')).status).toBe(409);
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'ME@test.dev', password: 'password1' });
      expect(login.status).toBe(200);
    });

    it('still signs in accounts stored with capitals', async () => {
      await signUp('old@test.dev');
      await prisma.user.updateMany({ data: { email: 'Old@Test.dev' } });
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'Old@Test.dev', password: 'password1' });
      expect(login.status).toBe(200);
    });

    it('answers simultaneous signups with one account and a conflict', async () => {
      const res = await Promise.all([
        signUp('a@test.dev'),
        signUp('a@test.dev'),
      ]);
      expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
    });
  });

  it('saves the notifications preference', async () => {
    const c = await client();
    const { body } = await c.send('patch', '/users/me', {
      notificationsOn: false,
    });
    expect(body).not.toHaveProperty('passwordHash');
    expect((await c.send('get', '/users/me')).body.notificationsOn).toBe(false);
  });
});
