import { sumByCurrency, type CurrencyAmount } from '@repo/shared/money';
import type { TransactionData } from '@/lib/types';

// Display sign relative to the user's own accounts:
//   money in  (+1): debit leg is a real account, credit leg is system
//                   (INCOME, loan borrowed/collected)
//   money out (−1): credit leg is a real account, debit leg is system
//                   (EXPENSE, loan lent/repaid)
//   neutral    (0): both legs are real accounts (TRANSFER)
// OPENING_BALANCE pairs the account with the system "Opening balances"
// equity account: an asset opening reads +, a liability (money owed) −.
export function txnSign(t: TransactionData): 1 | -1 | 0 {
  const debitSystem = t.debitAccount.isSystem;
  const creditSystem = t.creditAccount.isSystem;
  if (!debitSystem && creditSystem) return 1;
  if (debitSystem && !creditSystem) return -1;
  return 0;
}

// Both legs always share one currency (enforced by the API)
export function txnCurrency(t: TransactionData): string {
  return t.debitAccount.currencyCode;
}

// Signed totals per currency; transfers count as 0
export function txnTotals(txns: TransactionData[]): CurrencyAmount[] {
  return sumByCurrency(
    txns.map((t) => ({ currencyCode: txnCurrency(t), amount: txnSign(t) * Number(t.amount) })),
  );
}

// The user's own account involved (the non-system leg); transfers show from → to
export function txnAccountLabel(t: TransactionData): string {
  if (t.transactionType === 'TRANSFER') {
    return `${t.creditAccount.name} → ${t.debitAccount.name}`;
  }
  return t.debitAccount.isSystem ? t.creditAccount.name : t.debitAccount.name;
}

// `openingBalance` is the translated label for server-posted opening entries
export function txnTitle(t: TransactionData, labels?: { openingBalance: string }): string {
  if (t.description) return t.description;
  if (t.transactionType === 'OPENING_BALANCE') return labels?.openingBalance ?? 'Opening balance';
  if (t.transactionType === 'LOAN' && t.contact) return t.contact.name;
  if (t.subCategory) return t.subCategory.category.name;
  return t.transactionType === 'TRANSFER' ? 'Transfer' : 'Uncategorized';
}

// Icon key for CategoryIcon: category icon, or a per-type fallback
export function txnIcon(t: TransactionData): string {
  if (t.subCategory) return t.subCategory.category.icon;
  if (t.transactionType === 'OPENING_BALANCE') return 'flag';
  if (t.transactionType === 'TRANSFER') return 'wallet';
  if (t.transactionType === 'LOAN') return 'users';
  if (t.transactionType === 'INCOME') return 'trendUp';
  return 'receipt';
}
