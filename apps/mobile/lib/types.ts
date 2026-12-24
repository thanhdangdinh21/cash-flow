// API response shapes. Prisma Decimal columns arrive as strings over JSON —
// run them through num() in lib/format.ts before doing math.

export type AccountType = 'ASSET' | 'LIABILITY' | 'INCOME' | 'EXPENSE' | 'EQUITY';
// OPENING_BALANCE is server-generated: an account's starting balance, posted
// against the hidden "Opening balances" equity account. Never created here.
export type TransactionType = 'EXPENSE' | 'INCOME' | 'TRANSFER' | 'LOAN' | 'OPENING_BALANCE';
export type LoanDirection = 'LENT' | 'BORROWED';
export type LoanStatus = 'ACTIVE' | 'SETTLED';

export interface HoldingData {
  id: string;
  name: string;
  unitName: string;
  currentQuantity: string;
  currentCost: string;
}

export interface AccountData {
  id: string;
  name: string;
  type: AccountType;
  currencyCode: string;
  initialBalance: string;
  currentBalance: string;
  isDefault?: boolean;
  holdings: HoldingData[];
}

export interface AccountDetailData extends AccountData {
  monthIn: number;
  monthOut: number;
  // False once the account has a transaction besides its opening balance
  canChangeCurrency: boolean;
  lots: {
    id: string;
    type: 'DEBIT' | 'CREDIT';
    amount: string;
    quantity: string | null;
    holdingId: string | null;
    transaction: { id: string; date: string };
  }[];
}

export interface SubCategoryData {
  id: string;
  name: string;
  isDefault?: boolean;
}

export interface CategoryData {
  id: string;
  name: string;
  icon: string;
  accountType: AccountType | null;
  isDefault: boolean;
  subCategories: SubCategoryData[];
}

export interface ContactData {
  id: string;
  name: string;
  // One entry per currency still owed (> 0 they owe you, < 0 you owe them); empty = settled
  balances: { currencyCode: string; amount: string }[];
}

export interface LoanData {
  id: string;
  direction: LoanDirection;
  principal: string;
  remainingAmount: string;
  currencyCode: string;
  interestRate: string | null;
  interestPeriod: string | null;
  status: LoanStatus;
  date: string;
}

export interface TransactionAccountRef {
  id: string;
  name: string;
  type: AccountType;
  currencyCode: string;
  isSystem: boolean;
}

export interface TransactionData {
  id: string;
  transactionType: TransactionType;
  amount: string;
  date: string;
  description: string | null;
  notes: string | null;
  excludeFromReports: boolean;
  debitAccount: TransactionAccountRef;
  creditAccount: TransactionAccountRef;
  subCategory: (SubCategoryData & { category: { id: string; name: string; icon: string } }) | null;
  loan: Pick<LoanData, 'id' | 'direction' | 'remainingAmount' | 'status'> | null;
  contact: { id: string; name: string } | null;
}

export interface TransactionListData {
  items: TransactionData[];
  nextCursor: string | null;
}

export interface HomeReportCurrency {
  currencyCode: string;
  totalAssets: number;
  monthIncome: number;
  monthSpent: number;
  net: number;
  weeks: { label: string; income: number; spent: number }[];
}

// Every report has one entry per currency, main currency first. Amounts in
// different currencies are never added together. Spending and category trend
// have no entries when there is no activity.
export interface HomeReportData {
  currencies: HomeReportCurrency[];
  wallets: { id: string; name: string; currencyCode: string; currentBalance: string }[];
  recent: TransactionData[];
}

// GET /reports/net-worth-summary — the headline figures every screen shows:
// inYourAccounts = assets − liabilities (loans ignored);
// netWorth = inYourAccounts + owedToYou − youOwe (loan system accounts included)
export interface CurrencyNetWorth {
  currencyCode: string;
  assets: number;
  liabilities: number;
  inYourAccounts: number;
  owedToYou: number;
  youOwe: number;
  netWorth: number;
}

export interface NetWorthSummaryData {
  currencies: CurrencyNetWorth[];
}

export interface NetWorthReportData {
  currencies: {
    currencyCode: string;
    current: number;
    series: { label: string; value: number }[];
  }[];
}

export interface SpendingReportData {
  currencies: {
    currencyCode: string;
    total: number;
    dailyAverage: number;
    items: { categoryId: string | null; name: string; icon: string | null; amount: number }[];
  }[];
}

export interface CategoryTrendData {
  category: { id: string; name: string; icon: string };
  currencies: {
    currencyCode: string;
    thisMonth: number;
    average: number;
    series: { label: string; value: number }[];
  }[];
}
