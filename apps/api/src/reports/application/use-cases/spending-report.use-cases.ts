import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { sortCurrencies, userCurrencyOrder } from '../currency-groups';
import { monthRange } from '../month-range';
import { round4 } from '../net-worth.service';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

@Injectable()
export class SpendingByCategoryUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    userId: string,
    opts: { from?: string; to?: string; direction?: 'out' | 'in' },
  ) {
    const { start: defaultStart, end: defaultEnd } = monthRange();
    const start = opts.from ? new Date(opts.from) : defaultStart;
    const end = opts.to ? new Date(opts.to) : defaultEnd;
    const type = opts.direction === 'in' ? 'INCOME' : 'EXPENSE';

    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        transactionType: type,
        excludeFromReports: false,
        date: { gte: start, lt: end },
        deletedAt: null,
      },
      select: {
        amount: true,
        debitAccount: { select: { currencyCode: true } },
        subCategory: {
          select: {
            category: { select: { id: true, name: true, icon: true } },
          },
        },
      },
    });

    const elapsedDays = Math.max(
      1,
      Math.ceil(
        (Math.min(Date.now(), end.getTime()) - start.getTime()) / 86_400_000,
      ),
    );

    const order = await userCurrencyOrder(this.prisma, userId);
    const currencies = sortCurrencies(
      rows.map((r) => r.debitAccount.currencyCode),
      order,
    ).map((currencyCode) => {
      const { total, items } = totalsByCategory(
        rows.filter((r) => r.debitAccount.currencyCode === currencyCode),
      );
      return {
        currencyCode,
        total,
        dailyAverage: round4(total / elapsedDays),
        items,
      };
    });
    return { currencies };
  }
}

function totalsByCategory(
  rows: {
    amount: Prisma.Decimal;
    subCategory: {
      category: { id: string; name: string; icon: string };
    } | null;
  }[],
) {
  const byCat = new Map<
    string,
    {
      categoryId: string | null;
      name: string;
      icon: string | null;
      amount: number;
    }
  >();
  let total = 0;
  for (const r of rows) {
    const amount = Number(r.amount);
    total += amount;
    const cat = r.subCategory?.category ?? null;
    const key = cat?.id ?? '__uncategorized__';
    const item = byCat.get(key) ?? {
      categoryId: cat?.id ?? null,
      name: cat?.name ?? 'Uncategorized',
      icon: cat?.icon ?? null,
      amount: 0,
    };
    item.amount += amount;
    byCat.set(key, item);
  }

  return {
    total: round4(total),
    items: [...byCat.values()]
      .map((i) => ({ ...i, amount: round4(i.amount) }))
      .sort((a, b) => b.amount - a.amount),
  };
}

@Injectable()
export class CategoryTrendUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string, categoryId: string, months = 6) {
    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, userId, deletedAt: null },
    });
    if (!category) throw new NotFoundException('Category not found');

    const now = new Date();
    const startBoundary = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1),
    );
    const type = category.accountType === 'INCOME' ? 'INCOME' : 'EXPENSE';

    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        transactionType: type,
        excludeFromReports: false,
        date: { gte: startBoundary },
        subCategory: { categoryId },
        deletedAt: null,
      },
      select: {
        amount: true,
        date: true,
        debitAccount: { select: { currencyCode: true } },
      },
    });

    const order = await userCurrencyOrder(this.prisma, userId);
    const currencies = sortCurrencies(
      rows.map((r) => r.debitAccount.currencyCode),
      order,
    ).map((currencyCode) => {
      const byMonth = new Map<number, number>();
      for (const r of rows) {
        if (r.debitAccount.currencyCode !== currencyCode) continue;
        const key = r.date.getUTCFullYear() * 12 + r.date.getUTCMonth();
        byMonth.set(key, (byMonth.get(key) ?? 0) + Number(r.amount));
      }

      const series: { label: string; value: number }[] = [];
      for (let i = months - 1; i >= 0; i--) {
        const d = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1),
        );
        const key = d.getUTCFullYear() * 12 + d.getUTCMonth();
        series.push({
          label: MONTH_LABELS[d.getUTCMonth()],
          value: round4(byMonth.get(key) ?? 0),
        });
      }

      return {
        currencyCode,
        thisMonth: series.at(-1)?.value ?? 0,
        average: round4(
          series.reduce((s, p) => s + p.value, 0) / (series.length || 1),
        ),
        series,
      };
    });

    return {
      category: { id: category.id, name: category.name, icon: category.icon },
      currencies,
    };
  }
}
