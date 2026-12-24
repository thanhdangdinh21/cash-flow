import type { PrismaService } from '../../prisma/prisma.service';

/**
 * Amounts in different currencies are never added together: every report
 * returns one entry per currency. This gives the order of those entries: the
 * currency of the user's oldest visible account first.
 */
export async function userCurrencyOrder(
  prisma: PrismaService,
  userId: string,
): Promise<string[]> {
  const accounts = await prisma.account.findMany({
    where: {
      ownerId: userId,
      isSystem: false,
      isActive: true,
      deletedAt: null,
    },
    orderBy: { createdAt: 'asc' },
    select: { currencyCode: true },
  });
  return [...new Set(accounts.map((a) => a.currencyCode))];
}

/** `order` first, then any other currency (e.g. of a deleted account) A to Z. */
export function sortCurrencies(
  codes: Iterable<string>,
  order: string[],
): string[] {
  const rank = (code: string) => {
    const i = order.indexOf(code);
    return i === -1 ? order.length : i;
  };
  return [...new Set(codes)].sort(
    (a, b) => rank(a) - rank(b) || a.localeCompare(b),
  );
}

/**
 * Drops entries with nothing in them, such as the empty USD wallet every new
 * user starts with. If all are empty, keeps the first so there is a zero to show.
 */
export function withoutEmpty<T>(entries: T[], isEmpty: (entry: T) => boolean) {
  const used = entries.filter((entry) => !isEmpty(entry));
  return used.length > 0 ? used : entries.slice(0, 1);
}
