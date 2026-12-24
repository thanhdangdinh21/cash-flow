"use client";

import { useTranslation } from "react-i18next";
import { money, toAmount } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ContactBalance } from "@/lib/api/types";

/** What a contact owes you, or you owe them: one amount per currency. */
export function ContactBalances({
  balances,
  large = false,
}: {
  balances: ContactBalance[];
  large?: boolean;
}) {
  const { t } = useTranslation();
  if (balances.length === 0) {
    return <span className="block text-sm text-ink-3">{t("contacts.settled")}</span>;
  }
  return balances.map((b) => {
    const amount = toAmount(b.amount);
    return (
      <span key={b.currencyCode} className="block">
        <span
          className={cn(
            "amount block font-semibold",
            large ? "text-[26px]" : "text-sm",
            amount > 0 ? "text-positive" : "text-negative"
          )}
        >
          {money(Math.abs(amount), b.currencyCode)}
        </span>
        <span className="block text-[11px] uppercase tracking-wide text-ink-3">
          {amount > 0 ? t("contacts.owesYou") : t("contacts.youOwe")}
        </span>
      </span>
    );
  });
}
