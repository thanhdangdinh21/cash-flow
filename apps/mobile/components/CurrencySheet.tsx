import { Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { CURRENCIES } from '@repo/shared/currencies';
import { Row } from '@/components/ui/Row';
import { Sheet } from '@/components/ui/Sheet';

// Bottom sheet for picking one currency
export function CurrencySheet({
  visible,
  onClose,
  value,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  value: string;
  onSelect: (currencyCode: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('accounts.form.currency')} tall>
      {CURRENCIES.map((c, i) => (
        <Row
          key={c.code}
          first={i === 0}
          title={c.name}
          sub={c.code}
          trailing={
            c.code === value ? (
              <Ionicons name="checkmark" size={18} color="#181712" />
            ) : (
              <Text className="font-sans text-sm text-ink-3">{c.symbol}</Text>
            )
          }
          onPress={() => {
            onClose();
            if (c.code !== value) onSelect(c.code);
          }}
        />
      ))}
    </Sheet>
  );
}
