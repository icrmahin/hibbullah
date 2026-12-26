import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { goBack } from '@/utils/navigation';
import Screen from '../../../components/common/Screen';
import ScreenHeader from '../../../components/common/ScreenHeader';
import ResponsiveContainer from '../../../components/common/ResponsiveContainer';
import EmptyState from '../../../components/common/EmptyState';
import LoadingState from '../../../components/common/LoadingState';
import ErrorState from '../../../components/common/ErrorState';
import { useThemeColors } from '../../../providers/ThemeProvider';
import { useAdminInventory } from '../../../hooks/useAdmin';
import { useBottomInset } from '../../../hooks/useBottomInset';
import spacing from '../../../constants/spacing';
import { fontFamily, fontSize, lineHeight } from '../../../constants/typography';
import { formatDate } from '../../../utils/date';
import { radius } from '../../../constants/sizes';

const onBack = () => goBack('/(admin)');
type ExpiryWindow = 30 | 60 | 90 | 'expired';

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function ExpiryManagementScreen() {
  const colors = useThemeColors();
  const bottomInset = useBottomInset();
  const { data, loading, error, reload } = useAdminInventory();
  const [window, setWindow] = useState<ExpiryWindow>(60);
  const today = dateKey(new Date());

  const batches = useMemo(() => {
    const cutoff = new Date();
    if (typeof window === 'number') cutoff.setDate(cutoff.getDate() + window);
    const cutoffKey = dateKey(cutoff);

    return (data || [])
      .filter((row) => {
        if (!row.expiry_date || Number(row.quantity) <= 0) return false;
        const expiry = String(row.expiry_date).slice(0, 10);
        return window === 'expired' ? expiry < today : expiry >= today && expiry <= cutoffKey;
      })
      .map((row) => ({
        id: row.id,
        productName: row.products?.name ?? 'Unknown',
        batchNumber: row.batch_number,
        quantity: row.quantity,
        expiryDate: row.expiry_date,
      }))
      .sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate)));
  }, [data, today, window]);

  if (loading) {
    return (
      <Screen header={<ScreenHeader title="Expiry" subtitle="Monitor expiring batches" onBack={onBack} />}>
        <LoadingState label="Loading expiry" />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen header={<ScreenHeader title="Expiry" subtitle="Monitor expiring batches" onBack={onBack} />}>
        <ErrorState message={error} onRetry={reload} />
      </Screen>
    );
  }

  const options: { value: ExpiryWindow; label: string }[] = [
    { value: 30, label: '30 days' },
    { value: 60, label: '60 days' },
    { value: 90, label: '90 days' },
    { value: 'expired', label: 'Expired' },
  ];

  return (
    <Screen header={<ScreenHeader title="Expiry" subtitle="Monitor expiring batches" onBack={onBack} />}>
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: bottomInset }]}>
        <ResponsiveContainer sidebarAware>
          <View style={styles.filters} accessibilityRole="radiogroup">
            {options.map((option) => {
              const selected = window === option.value;
              return (
                <Pressable
                  key={option.label}
                  onPress={() => setWindow(option.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[
                    styles.filter,
                    {
                      backgroundColor: selected ? colors.primarySoft : colors.backgroundAlt,
                      borderColor: selected ? colors.borderFocus : colors.borderSoft,
                    },
                  ]}
                >
                  <Text style={[styles.filterText, { color: selected ? colors.accent : colors.textMuted }]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.resultCount, { color: colors.textMuted }]}>
            {batches.length} {batches.length === 1 ? 'batch' : 'batches'} {window === 'expired' ? 'with expired stock' : `expiring within ${window} days`}
          </Text>
          {batches.length === 0 ? (
            <EmptyState
              title={window === 'expired' ? 'No expired stock' : 'Nothing expiring'}
              message={window === 'expired' ? 'No expired batches with remaining stock.' : `No batches expire within the next ${window} days.`}
            />
          ) : (
            batches.map((item) => (
              <View key={item.id} style={[styles.card, { backgroundColor: colors.backgroundAlt }]}>
                <Text style={[styles.heading, { color: colors.text }]}>{item.productName}</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>Batch: {item.batchNumber}</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>Expiry: {formatDate(item.expiryDate ?? '')}</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>Remaining quantity: {item.quantity}</Text>
              </View>
            ))
          )}
        </ResponsiveContainer>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: spacing.lg, paddingHorizontal: spacing.lg, gap: spacing.md },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  filter: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  filterText: { fontFamily: fontFamily.pjsSemiBold, fontSize: fontSize.footnote, lineHeight: fontSize.footnote * lineHeight.normal },
  resultCount: { fontFamily: fontFamily.pjsRegular, fontSize: fontSize.caption, lineHeight: fontSize.caption * lineHeight.normal },
  card: { borderRadius: radius.lg, padding: spacing.lg },
  heading: { fontFamily: fontFamily.soraSemiBold, fontSize: fontSize.subhead, lineHeight: fontSize.subhead * lineHeight.tight, letterSpacing: -0.2 },
  meta: { fontFamily: fontFamily.pjsRegular, fontSize: fontSize.footnote, lineHeight: fontSize.footnote * lineHeight.normal, marginTop: spacing.xs },
});
