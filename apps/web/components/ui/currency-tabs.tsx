"use client";

import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

/**
 * For panels that can show one currency at a time (charts). Returns the entry
 * to show, plus tabs to switch; the tabs are null with a single currency.
 */
export function useCurrencyTabs<T extends { currencyCode: string }>(
  entries: T[] | undefined
): { entry: T | undefined; tabs: ReactNode } {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  const entry = entries?.find((e) => e.currencyCode === picked) ?? entries?.[0];

  const tabs =
    entries && entries.length > 1 ? (
      <div role="group" aria-label={t("accounts.form.currency")} className="flex items-center gap-1">
        {entries.map(({ currencyCode }) => {
          const active = currencyCode === entry?.currencyCode;
          return (
            <button
              key={currencyCode}
              type="button"
              aria-pressed={active}
              onClick={() => setPicked(currencyCode)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                active
                  ? "border-ink bg-ink text-paper"
                  : "border-line-2 bg-surface text-ink-2 hover:bg-paper-2"
              )}
            >
              {currencyCode}
            </button>
          );
        })}
      </div>
    ) : null;

  return { entry, tabs };
}
