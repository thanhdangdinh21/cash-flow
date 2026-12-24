import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { balanceDelta } from '../../../transactions/application/balance.helpers';
import {
  sortCurrencies,
  userCurrencyOrder,
  withoutEmpty,
} from '../currency-groups';
import { NetWorthService, round4 } from '../net-worth.service';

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

// Net worth series derived by replaying journal-entry deltas backwards from
// the live balances — cheap at v1 scale; NetWorthSnapshot is the escape hatch.
@Injectable()
export class NetWorthReportUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly netWorth: NetWorthService,
  ) {}

  async execute(userId: string, period: 'month' | 'year' = 'month') {
    const points = period === 'month' ? 6 : 12;
    const now = new Date();
    // Month boundaries, oldest first; the last boundary is the start of next month
    const boundaries: Date[] = [];
    for (let i = points - 1; i >= -1; i--) {
      boundaries.push(
        new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)),
      );
    }

    const [summary, order, entries] = await Promise.all([
      this.netWorth.summary(userId),
      userCurrencyOrder(this.prisma, userId),
      this.prisma.journalEntry.findMany({
        where: {
          // Same accounts as NetWorthService. `current` leaves deleted accounts
          // out, so replaying their entries would shift every past month.
          account: {
            ownerId: userId,
            type: { in: ['ASSET', 'LIABILITY'] },
            isActive: true,
            deletedAt: null,
          },
          transaction: { date: { gte: boundaries[0] } },
          deletedAt: null,
        },
        select: {
          type: true,
          amount: true,
          account: { select: { type: true, currencyCode: true } },
          transaction: { select: { date: true } },
        },
      }),
    ]);

    // Net-worth delta per currency and month (asset deltas add, liability subtract)
    const deltas = new Map<string, Map<number, number>>();
    for (const e of entries) {
      const d = e.transaction.date;
      const key = d.getUTCFullYear() * 12 + d.getUTCMonth();
      const delta = balanceDelta(e.account.type, e.type, Number(e.amount));
      const signed = e.account.type === 'ASSET' ? delta : -delta;
      const months =
        deltas.get(e.account.currencyCode) ?? new Map<number, number>();
      months.set(key, (months.get(key) ?? 0) + signed);
      deltas.set(e.account.currencyCode, months);
    }

    // Same rule as every other screen (see NetWorthService). A currency can be
    // empty today and still have history, so it isn't only the summary's list.
    const currentOf = new Map(
      summary.currencies.map((c) => [c.currencyCode, c.netWorth]),
    );
    const currencies = sortCurrencies(
      [...currentOf.keys(), ...deltas.keys()],
      order,
    ).map((currencyCode) => {
      const current = currentOf.get(currencyCode) ?? 0;
      // Walk backwards: value at end of month M = value at end of M+1 − delta(M+1)
      const series: { label: string; value: number }[] = [];
      let value = current;
      for (let i = points - 1; i >= 0; i--) {
        const monthStart = boundaries[i];
        const key = monthStart.getUTCFullYear() * 12 + monthStart.getUTCMonth();
        series.unshift({
          label: MONTH_LABELS[monthStart.getUTCMonth()],
          value: round4(value),
        });
        value -= deltas.get(currencyCode)?.get(key) ?? 0;
      }
      return { currencyCode, current, series };
    });

    return {
      currencies: withoutEmpty(currencies, (c) =>
        c.series.every((p) => p.value === 0),
      ),
    };
  }
}
