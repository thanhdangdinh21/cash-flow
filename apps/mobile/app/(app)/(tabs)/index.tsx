import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useHomeReport, useMe, useNetWorthSummary } from '@/lib/hooks';
import type { CurrencyNetWorth, HomeReportData, NetWorthSummaryData } from '@/lib/types';
import { eyebrowDate, money, num } from '@/lib/format';
import { Page } from '@/components/ui/Page';
import { Eyebrow } from '@/components/ui/Eyebrow';
import { useCurrencyTabs } from '@/components/ui/CurrencyTabs';
import { ListBlock } from '@/components/ui/ListBlock';
import { Row } from '@/components/ui/Row';
import { Tile } from '@/components/ui/Tile';
import { FlowChart } from '@/components/charts/FlowChart';
import { GhostChart } from '@/components/charts/GhostChart';
import { TxnRow } from '@/components/TxnRow';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Home — design Direction C "Editorial: big & quiet"
export default function HomeScreen() {
  const { t } = useTranslation();
  const { data: me } = useMe();
  const { data: report, isLoading } = useHomeReport();
  const { data: netWorth, isLoading: netWorthLoading } = useNetWorthSummary();

  const firstName = me?.name?.split(' ')[0] ?? '';

  if (isLoading || netWorthLoading || !report) {
    return (
      <Page>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#181712" />
        </View>
      </Page>
    );
  }

  // First run — nothing added yet (seeded accounts arrive empty)
  const isFirstRun = report.currencies.every((c) => c.totalAssets === 0) && report.recent.length === 0;

  return (
    <Page>
      {/* Editorial header */}
      <View className="flex-row items-start justify-between mb-6">
        <View>
          <Eyebrow className="mb-2">{eyebrowDate()}</Eyebrow>
          <Text className="font-sans-semibold text-ink" style={{ fontSize: 27, letterSpacing: -0.55 }}>
            {t('home.hello', { name: firstName })}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/profile')}
          activeOpacity={0.7}
          className="w-11 h-11 rounded-md items-center justify-center"
        >
          <Ionicons name="person-circle-outline" size={26} color="#181712" />
        </TouchableOpacity>
      </View>

      {isFirstRun ? (
        <HomeEmpty currencyCode={report.currencies[0]?.currencyCode ?? 'USD'} />
      ) : (
        <HomeBody report={report} netWorth={netWorth} />
      )}
    </Page>
  );
}

// First-run empty state — muted $0 hero, first-steps list, ghost cash-flow panel
function HomeEmpty({ currencyCode }: { currencyCode: string }) {
  const { t } = useTranslation();
  const chevron = <Ionicons name="chevron-forward" size={16} color="#8C897D" />;

  return (
    <>
      {/* Hero — zero, quietly */}
      <View className="mb-6">
        <Eyebrow className="mb-3">{t('home.inYourAccounts')}</Eyebrow>
        <Text
          className="font-sans-semibold text-ink-3"
          style={{ fontSize: 52, letterSpacing: -1.8, lineHeight: 52, fontVariant: ['tabular-nums'] }}
        >
          {money(0, currencyCode)}
        </Text>
        <Text className="font-sans text-[13.5px] text-ink-3 mt-3.5">{t('home.emptyHero')}</Text>
      </View>

      {/* First steps */}
      <ListBlock eyebrow={t('home.firstSteps')} className="mb-6">
        <Row
          first
          tile={<Tile icon="wallet-outline" dashed />}
          title={t('home.addAccount')}
          sub={t('home.addAccountSub')}
          trailing={chevron}
          onPress={() => router.push('/accounts/create')}
        />
        <Row
          tile={<Tile icon="add" dashed />}
          title={t('home.recordTransaction')}
          sub={t('home.recordTransactionSub')}
          trailing={chevron}
          onPress={() => router.push('/add')}
        />
      </ListBlock>

      {/* Cash flow — ghost panel */}
      <View className="bg-paper-2 rounded-xl px-[18px] pt-5 pb-[18px]">
        <Eyebrow className="mb-2.5">{t('home.cashFlow')}</Eyebrow>
        <Text className="font-sans text-[13.5px] text-ink-3">{t('home.emptyFlow')}</Text>
        <GhostChart labels={[1, 2, 3, 4].map((n) => t('home.weekShort', { n }))} />
      </View>
    </>
  );
}

// "Net worth $X · Owed to you $Y · You owe $Z", only the non-zero loan sides
function netWorthLine(c: CurrencyNetWorth, t: TFunction): string {
  const parts = [t('netWorth.value', { amount: money(c.netWorth, c.currencyCode) })];
  if (c.owedToYou) {
    parts.push(t('netWorth.owedToYou', { amount: money(c.owedToYou, c.currencyCode) }));
  }
  if (c.youOwe) {
    parts.push(t('netWorth.youOwe', { amount: money(c.youOwe, c.currencyCode) }));
  }
  return parts.join(' · ');
}

// This month's net flow in one currency
function NetPill({ net, currencyCode }: { net: number; currencyCode: string }) {
  const { t } = useTranslation();
  const up = net >= 0;
  return (
    <View className="flex-row items-center gap-2.5">
      <View
        className={`flex-row items-center gap-1.5 px-2.5 py-[5px] rounded-full ${
          up ? 'bg-positive-soft' : 'bg-negative-soft'
        }`}
      >
        <View className={`w-1.5 h-1.5 rounded-full ${up ? 'bg-positive-2' : 'bg-negative-2'}`} />
        <Text
          className={`font-sans-semibold text-xs ${up ? 'text-positive-2' : 'text-negative-2'}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {t('home.net')} {money(net, currencyCode, { sign: true, cents: false })}
        </Text>
      </View>
      <Text className="font-sans text-[13px] text-ink-3">
        {up ? t('home.upThisMonth') : t('home.downThisMonth')}
      </Text>
    </View>
  );
}

function HomeBody({
  report,
  netWorth,
}: {
  report: HomeReportData;
  netWorth: NetWorthSummaryData | undefined;
}) {
  const { t } = useTranslation();
  const monthName = MONTHS[new Date().getMonth()];
  const heroes = netWorth?.currencies ?? [];
  // Several currencies stack, so their amounts are a step smaller
  const heroSize = heroes.length > 1 ? 36 : 52;
  // Only currencies with activity this month get a tab
  const { entry: flow, tabs: flowTabs } = useCurrencyTabs(
    report.currencies.filter((c) => c.weeks.length > 0),
  );

  return (
    <>
      {/* Hero — money in your own accounts (loans ignored), one amount per
          currency; net worth underneath adds what contacts owe you and
          subtracts what you owe them */}
      <View className="mb-3.5">
        <Eyebrow className="mb-3">{t('home.inYourAccounts')}</Eyebrow>
        {heroes.map((c) => (
          <View key={c.currencyCode} className="mb-3">
            <Text
              className={`font-sans-semibold ${c.inYourAccounts < 0 ? 'text-negative' : 'text-ink'}`}
              style={{
                fontSize: heroSize,
                lineHeight: heroSize,
                letterSpacing: -heroSize / 29,
                fontVariant: ['tabular-nums'],
              }}
              adjustsFontSizeToFit
              numberOfLines={1}
            >
              {money(c.inYourAccounts, c.currencyCode)}
            </Text>
            <Text
              className="font-sans text-[13px] text-ink-3 mt-2"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {netWorthLine(c, t)}
            </Text>
          </View>
        ))}
        <View className="flex-row flex-wrap gap-2 mt-2">
          {report.currencies.map((c) => (
            <NetPill key={c.currencyCode} net={c.net} currencyCode={c.currencyCode} />
          ))}
        </View>
      </View>

      {/* Wallets — where it sits */}
      <ListBlock eyebrow={t('home.whereItSits')} className="mt-6 mb-6">
        {report.wallets.map((w, i) => (
          <Row
            key={w.id}
            first={i === 0}
            tile={<Tile icon="wallet-outline" />}
            title={w.name}
            sub={w.currencyCode}
            trailing={
              <Text
                className="font-sans-semibold text-base text-ink"
                style={{ fontVariant: ['tabular-nums'], letterSpacing: -0.16 }}
              >
                {money(num(w.currentBalance), w.currencyCode)}
              </Text>
            }
            onPress={() => router.push(`/accounts/${w.id}`)}
          />
        ))}
      </ListBlock>

      {/* Cash flow — diverging viz on a sunken panel */}
      <View className="bg-paper-2 rounded-xl px-4 pt-5 pb-4 mb-7">
        <Eyebrow className="mb-3.5">{`${t('home.cashFlow')} · ${monthName}`}</Eyebrow>
        {flowTabs}
        {flow ? (
          <>
            <View className="flex-row gap-4 mb-4">
              <View>
                <Text className="font-sans text-[12.5px] text-ink-3 mb-0.5">{t('home.in')}</Text>
                <Text
                  className="font-sans-semibold text-2xl text-positive"
                  style={{ fontVariant: ['tabular-nums'], letterSpacing: -0.5 }}
                >
                  {money(flow.monthIncome, flow.currencyCode, { sign: true, cents: false })}
                </Text>
              </View>
              <View className="w-px bg-line-2" />
              <View>
                <Text className="font-sans text-[12.5px] text-ink-3 mb-0.5">{t('home.out')}</Text>
                <Text
                  className="font-sans-semibold text-2xl text-negative"
                  style={{ fontVariant: ['tabular-nums'], letterSpacing: -0.5 }}
                >
                  {money(-flow.monthSpent, flow.currencyCode, { cents: false })}
                </Text>
              </View>
            </View>
            <FlowChart data={flow.weeks} />
          </>
        ) : (
          <Text className="font-sans text-sm text-ink-4 py-3">{t('home.noFlow')}</Text>
        )}
      </View>

      {/* Recent */}
      <ListBlock
        eyebrow={t('home.recent')}
        trailing={
          <TouchableOpacity onPress={() => router.push('/activity')} hitSlop={8}>
            <Text className="font-sans-semibold text-[13px] text-ink-3">{t('home.seeAll')}</Text>
          </TouchableOpacity>
        }
      >
        {report.recent.length === 0 ? (
          <Text className="font-sans text-sm text-ink-4 py-4">{t('activity.empty')}</Text>
        ) : (
          report.recent.map((txn, i) => <TxnRow key={txn.id} txn={txn} first={i === 0} />)
        )}
      </ListBlock>
    </>
  );
}
