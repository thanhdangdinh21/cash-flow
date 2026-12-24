import { formatMoney, type CurrencyAmount } from '@repo/shared/money';
import { getI18n } from '@/lib/i18n';

/** An amount in its own currency, written the way the current UI language does. */
export function money(
  value: number | string,
  currencyCode: string,
  opts: { sign?: boolean; cents?: boolean } = {},
): string {
  return formatMoney(value, currencyCode, { ...opts, lang: getI18n().language });
}

/** Per-currency totals on one line: "$10.00 · ₫50,000". */
export function moneyList(
  totals: CurrencyAmount[],
  opts: { sign?: boolean; cents?: boolean } = {},
): string {
  return totals.map((x) => money(x.amount, x.currencyCode, opts)).join(' · ');
}

export function num(value: number | string | null | undefined): number {
  if (value == null) return 0;
  return typeof value === 'string' ? parseFloat(value || '0') : value;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "Mon · Mar 24" — the home screen's date eyebrow
export function eyebrowDate(d: Date = new Date()): string {
  return `${DAYS[d.getDay()]} · ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

// "Today · Mar 24" / "Yesterday · Mar 23" / "Fri · Mar 20" — activity day groups
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(today) - startOf(d)) / 86_400_000);
  const md = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  if (diffDays === 0) return `Today · ${md}`;
  if (diffDays === 1) return `Yesterday · ${md}`;
  return `${DAYS[d.getDay()]} · ${md}`;
}

// "Today · Mar 24" for form fields (falls through to "Mar 24, 2026")
export function fieldDate(d: Date): string {
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  const md = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  if (sameDay) return `Today · ${md}`;
  return d.getFullYear() === today.getFullYear() ? md : `${md}, ${d.getFullYear()}`;
}

// "March 2026" — activity header eyebrow
export function monthYear(d: Date = new Date()): string {
  const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${FULL[d.getMonth()]} ${d.getFullYear()}`;
}
