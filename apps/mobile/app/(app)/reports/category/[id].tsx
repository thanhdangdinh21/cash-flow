import { ActivityIndicator, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useCategoryTrend } from '@/lib/hooks';
import { money } from '@/lib/format';
import { Page } from '@/components/ui/Page';
import { Head } from '@/components/ui/Head';
import { useCurrencyTabs } from '@/components/ui/CurrencyTabs';
import { Stat, StatDivider } from '@/components/ui/Stat';
import { LineChart } from '@/components/charts/LineChart';

// Category trend over 6 months (design CatTrend)
export default function CategoryTrendScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { data: report, isLoading } = useCategoryTrend(id);
  const { entry, tabs } = useCurrencyTabs(report?.currencies);

  if (isLoading || !report) {
    return (
      <Page>
        <Head title="" />
        <View className="py-16 items-center">
          <ActivityIndicator color="#181712" />
        </View>
      </Page>
    );
  }

  return (
    <Page>
      <Head eyebrow={t('insights.trendEyebrow')} title={report.category.name} />

      {entry ? (
        <>
          {tabs}
          <View className="flex-row gap-4 mb-5">
            <Stat big label={t('insights.thisMonthLabel')} value={money(entry.thisMonth, entry.currencyCode, { cents: false })} />
            <StatDivider />
            <Stat big label={t('insights.sixMonthAvg')} value={money(entry.average, entry.currencyCode, { cents: false })} />
          </View>

          <View className="bg-paper-2 rounded-xl px-3.5 pt-4 pb-3 mb-4.5 mb-5">
            <LineChart data={entry.series} stroke="#BE4A30" />
          </View>
        </>
      ) : (
        <Text className="font-sans text-base text-ink-4 py-12 text-center">
          {t('insights.noSpending')}
        </Text>
      )}
    </Page>
  );
}
