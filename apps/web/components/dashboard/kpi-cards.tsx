"use client";

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { CurrencyAmount } from "@repo/shared/money";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import { owedLine } from "@/lib/net-worth";
import { SkeletonBlock } from "@/components/ui/query-state";
import type { HomeReport, HomeReportCurrency, NetWorthSummary } from "@/lib/api/types";

function KpiCard({
  label,
  amounts,
  sub,
  tone,
}: {
  label: string;
  /** One line per currency. Undefined while loading */
  amounts: CurrencyAmount[] | undefined;
  sub: ReactNode;
  tone: (amount: number) => "positive" | "negative" | undefined;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-3.5">
      <div className="eyebrow">{label}</div>
      {amounts === undefined ? (
        <SkeletonBlock className="mt-1.5 h-7 w-28" />
      ) : (
        <div className="mt-1.5">
          {amounts.map(({ currencyCode, amount }) => (
            <div
              key={currencyCode}
              className={cn(
                "amount text-xl font-semibold tracking-tight",
                { positive: "text-positive", negative: "text-negative", none: "text-ink" }[
                  tone(amount) ?? "none"
                ]
              )}
            >
              {money(amount, currencyCode)}
            </div>
          ))}
        </div>
      )}
      <div className="mt-1 text-[11.5px] text-ink-3">{sub}</div>
    </div>
  );
}

/** Currencies where the figure isn't zero, or the main one at zero if none is. */
function amountsOf(
  currencies: HomeReportCurrency[],
  figure: (c: HomeReportCurrency) => number
): CurrencyAmount[] {
  const all = currencies.map((c) => ({ currencyCode: c.currencyCode, amount: figure(c) }));
  const used = all.filter((a) => a.amount !== 0);
  return used.length > 0 ? used : all.slice(0, 1);
}

export function KpiCards({
  report,
  netWorth,
}: {
  report: HomeReport;
  /** From GET /reports/net-worth-summary (in your accounts + net worth); undefined while loading */
  netWorth: NetWorthSummary | undefined;
}) {
  const { t } = useTranslation();
  const { currencies } = report;
  const active = currencies.filter((c) => c.monthIncome > 0 || c.monthSpent > 0);

  function netSub({ monthIncome, net }: HomeReportCurrency): string {
    return net >= 0 && monthIncome > 0
      ? t("web.dashboard.kpi.netSubKept", { pct: Math.round((net / monthIncome) * 100) })
      : t("web.dashboard.kpi.netSubOver");
  }

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        label={t("web.dashboard.kpi.inYourAccounts")}
        amounts={netWorth?.currencies.map((c) => ({
          currencyCode: c.currencyCode,
          amount: c.inYourAccounts,
        }))}
        sub={
          netWorth
            ? netWorth.currencies.map((c) => (
                <div key={c.currencyCode}>
                  {[t("netWorth.value", { amount: money(c.netWorth, c.currencyCode) }), owedLine(c, t)]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              ))
            : "\u00a0"
        }
        tone={(amount) => (amount < 0 ? "negative" : undefined)}
      />
      <KpiCard
        label={t("web.dashboard.kpi.monthIncome")}
        amounts={amountsOf(currencies, (c) => c.monthIncome)}
        sub={t("web.dashboard.kpi.monthIncomeSub")}
        tone={() => "positive"}
      />
      <KpiCard
        label={t("web.dashboard.kpi.monthSpent")}
        amounts={amountsOf(currencies, (c) => -c.monthSpent)}
        sub={t("web.dashboard.kpi.monthSpentSub")}
        tone={(amount) => (amount < 0 ? "negative" : undefined)}
      />
      <KpiCard
        label={t("web.dashboard.kpi.net")}
        amounts={amountsOf(currencies, (c) => c.net)}
        sub={
          active.length === 0
            ? t("web.dashboard.kpi.netSubEmpty")
            : active.map((c) => (
                <div key={c.currencyCode}>
                  {active.length > 1 ? `${c.currencyCode}: ${netSub(c)}` : netSub(c)}
                </div>
              ))
        }
        tone={(amount) => (amount > 0 ? "positive" : amount < 0 ? "negative" : undefined)}
      />
    </div>
  );
}
