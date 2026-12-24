"use client";

import { Fragment, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { CreditCard, Gem, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SkeletonBlock } from "@/components/ui/query-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useNetWorthSummary } from "@/hooks/use-reports";
import { sumByCurrency } from "@repo/shared/money";
import { money, moneyList, toAmount } from "@/lib/format";
import { owedLine } from "@/lib/net-worth";
import { cn } from "@/lib/utils";
import type { Account, AccountType, CurrencyNetWorth } from "@/lib/api/types";

const TYPE_ORDER: AccountType[] = ["ASSET", "LIABILITY", "INCOME", "EXPENSE", "EQUITY"];

const TYPE_ICON: Record<AccountType, LucideIcon> = {
  ASSET: Wallet,
  LIABILITY: CreditCard,
  INCOME: TrendingUp,
  EXPENSE: TrendingUp,
  EQUITY: TrendingUp,
};

function accountIcon(account: Account): LucideIcon {
  if (account.holdings && account.holdings.length > 0) return Gem;
  return TYPE_ICON[account.type];
}

function CurrencyFigures({ figures }: { figures: CurrencyNetWorth }) {
  const { t } = useTranslation();
  const { currencyCode, inYourAccounts, netWorth, assets, liabilities } = figures;
  const owed = owedLine(figures, t);
  const parts = [
    { label: t("web.accounts.netWorth"), value: netWorth, negative: netWorth < 0 },
    { label: t("accounts.group.ASSET"), value: assets, negative: false },
    { label: t("accounts.group.LIABILITY"), value: liabilities, negative: true },
  ];

  return (
    <div className="flex flex-wrap items-baseline gap-6 border-b border-line py-4 last:border-b-0">
      <div>
        <span className="eyebrow">{t("web.accounts.inYourAccounts")}</span>
        <div
          className={cn(
            "amount mt-1 text-[26px] font-semibold",
            inYourAccounts < 0 ? "text-negative" : "text-ink"
          )}
        >
          {money(inYourAccounts, currencyCode)}
        </div>
        {owed && <div className="mt-1 text-xs text-ink-3">{owed}</div>}
      </div>
      <div className="ml-auto flex gap-6 text-right">
        {parts.map((part) => (
          <div key={part.label}>
            <span className="eyebrow">{part.label}</span>
            <div
              className={cn(
                "amount mt-1 text-sm font-semibold",
                part.negative ? "text-negative" : "text-ink"
              )}
            >
              {money(part.value, currencyCode)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AccountsTable({
  accounts,
  selectedId,
  onSelect,
}: {
  accounts: Account[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();

  const groups = useMemo(
    () =>
      TYPE_ORDER.map((type) => ({
        type,
        items: accounts.filter((a) => a.type === type),
      })).filter((g) => g.items.length > 0),
    [accounts]
  );

  // Both figures come from the API so every screen agrees. "In your accounts"
  // ignores loans; net worth adds what contacts owe you and subtracts what you
  // owe them (hidden system accounts), which the owed line spells out.
  const summary = useNetWorthSummary().data;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-lg border border-line bg-surface">
      {/* One row per currency: amounts in different currencies are never added */}
      <div className="border-b border-line px-5">
        {summary ? (
          summary.currencies.map((c) => <CurrencyFigures key={c.currencyCode} figures={c} />)
        ) : (
          <div className="py-4">
            <span className="eyebrow">{t("web.accounts.inYourAccounts")}</span>
            <SkeletonBlock className="mt-1 h-[34px] w-40" />
          </div>
        )}
      </div>

      {accounts.length === 0 ? (
        <p className="px-5 py-12 text-center text-sm text-ink-4">{t("accounts.empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("accounts.form.name")}</TableHead>
              <TableHead>{t("accounts.form.currency")}</TableHead>
              <TableHead className="text-right">{t("web.accounts.balance")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => {
              const subtotals = sumByCurrency(
                group.items.map((a) => ({
                  currencyCode: a.currencyCode,
                  amount: toAmount(a.currentBalance),
                }))
              );
              return (
                <Fragment key={group.type}>
                  <TableRow className="bg-paper-2 hover:bg-paper-2">
                    <TableCell colSpan={2} className="py-2 text-xs font-semibold text-ink-3">
                      {t(`accounts.group.${group.type}`)} · {group.items.length}
                    </TableCell>
                    <TableCell className="amount py-2 text-right text-xs font-semibold text-ink-3">
                      {moneyList(subtotals)}
                    </TableCell>
                  </TableRow>
                  {group.items.map((account) => {
                    const Icon = accountIcon(account);
                    const isCommodity = Boolean(account.holdings && account.holdings.length > 0);
                    return (
                      <TableRow
                        key={account.id}
                        data-state={account.id === selectedId ? "selected" : undefined}
                        className="cursor-pointer"
                        onClick={() => onSelect(account.id)}
                      >
                        <TableCell>
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-paper-2 text-ink-2">
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <span className="truncate font-medium text-ink">{account.name}</span>
                            {account.isDefault && (
                              <Badge variant="secondary" className="shrink-0">
                                {t("accounts.defaultAccount")}
                              </Badge>
                            )}
                            {isCommodity && (
                              <Badge variant="secondary" className="shrink-0">
                                {t("accounts.commodity")}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-ink-3">{account.currencyCode}</TableCell>
                        <TableCell
                          className={cn(
                            "amount text-right font-semibold",
                            toAmount(account.currentBalance) < 0 ? "text-negative" : "text-ink"
                          )}
                        >
                          {money(account.currentBalance, account.currencyCode)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
