import { CURRENCIES } from "./currencies";

// Currencies with no minor unit in everyday use: ₫50,000, never ₫50,000.00
const NO_DECIMALS = new Set(["VND", "JPY", "KRW"]);
const LOCALES: Record<string, string> = { en: "en-US", vi: "vi-VN" };
const symbols = new Map(CURRENCIES.map((c) => [c.code, c.symbol]));

/** The currency's symbol, or its code when it isn't in our list. */
export function currencySymbol(currencyCode: string): string {
  return symbols.get(currencyCode) ?? currencyCode;
}

export interface FormatMoneyOptions {
  /** Also show "+" on positive amounts. Negative amounts always show "−". */
  sign?: boolean;
  /** false rounds to whole units (default true). */
  cents?: boolean;
  /** UI language, "en" or "vi" (default "en"). */
  lang?: string;
}

/**
 * Formats an amount the way the UI language writes it:
 *   en: $1,234.50 · ₫5,000,000     vi: 1.234,50 $ · 5.000.000 ₫
 *
 * Only grouping and decimals come from Intl. The symbol comes from our own
 * list, so web and mobile (whose JS engine has a smaller Intl) always match.
 */
export function formatMoney(
  value: number | string,
  currencyCode: string,
  { sign = false, cents = true, lang = "en" }: FormatMoneyOptions = {},
): string {
  const amount = Number(value);
  const digits = cents && !NO_DECIMALS.has(currencyCode) ? 2 : 0;
  const number = new Intl.NumberFormat(LOCALES[lang] ?? LOCALES.en, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Math.abs(amount));

  const symbol = currencySymbol(currencyCode);
  const gap = /[a-z]$/i.test(symbol) ? "\u00a0" : "";
  const text =
    lang === "vi" ? `${number}\u00a0${symbol}` : `${symbol}${gap}${number}`;
  if (amount < 0) return `− ${text}`;
  return sign ? `+ ${text}` : text;
}

export interface CurrencyAmount {
  currencyCode: string;
  amount: number;
}

/**
 * Totals per currency, in order of first appearance. Amounts in different
 * currencies are never added together.
 */
export function sumByCurrency(items: CurrencyAmount[]): CurrencyAmount[] {
  const totals = new Map<string, number>();
  for (const { currencyCode, amount } of items) {
    totals.set(currencyCode, (totals.get(currencyCode) ?? 0) + amount);
  }
  return [...totals].map(([currencyCode, amount]) => ({ currencyCode, amount }));
}
