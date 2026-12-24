import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Segs } from '@/components/ui/Segs';

// For blocks that show one currency at a time (charts). Returns the entry to
// show, plus chips to switch; the chips are null with a single currency.
export function useCurrencyTabs<T extends { currencyCode: string }>(
  entries: T[] | undefined,
): { entry: T | undefined; tabs: ReactNode } {
  const [picked, setPicked] = useState<string | null>(null);
  const entry = entries?.find((e) => e.currencyCode === picked) ?? entries?.[0];
  const tabs =
    entries && entry && entries.length > 1 ? (
      <View className="mb-4">
        <Segs
          options={entries.map((e) => e.currencyCode)}
          value={entry.currencyCode}
          onChange={setPicked}
          wrap
        />
      </View>
    ) : null;
  return { entry, tabs };
}
