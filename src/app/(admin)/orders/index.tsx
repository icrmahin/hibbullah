import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import Screen from '../../../components/common/Screen';
import ScreenHeader from '../../../components/common/ScreenHeader';
import EmptyState from '../../../components/common/EmptyState';
import ResponsiveContainer from '../../../components/common/ResponsiveContainer';
import SearchBar from '../../../components/common/SearchBar';
import StatusBadge from '../../../components/common/StatusBadge';
import LoadingState from '../../../components/common/LoadingState';
import ErrorState from '../../../components/common/ErrorState';
import { useThemeColors } from '../../../providers/ThemeProvider';
import { useResponsive } from '../../../hooks/useResponsive';
import { useAdminOrders } from '../../../hooks/useAdmin';
import { useBottomInset } from '../../../hooks/useBottomInset';
import spacing from '../../../constants/spacing';
import { fontFamily, fontSize, lineHeight } from '../../../constants/typography';
import { radius } from '../../../constants/sizes';
import { statusTone } from '../../../utils/statusTone';
import { orderStatusLabel } from '../../../utils/displayLabels';
import type { Order, OrderStatus } from '../../../types/order';

const ORDER_FILTERS: ({ value: OrderStatus | undefined; label: string })[] = [
  { value: undefined, label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'RETURNED', label: 'Returned' },
];

function OrderRow({ order }: { order: Order }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.row, { backgroundColor: colors.backgroundAlt }]}>
      <View style={styles.rowContent}>
        <Text style={[styles.orderNumber, { color: colors.text }]}>{order.orderNumber}</Text>
        <Text style={[styles.customer, { color: colors.textMuted }]}>{order.customerName}</Text>
      </View>
      <StatusBadge label={orderStatusLabel(order.status)} tone={statusTone(order.status)} />
      <Pressable
        onPress={() => router.push({ pathname: '/(admin)/orders/[orderId]', params: { orderId: order.id } })}
        accessibilityRole="button"
        accessibilityLabel={`Review order ${order.orderNumber} for ${order.customerName}`}
        hitSlop={8}
        android_ripple={{ color: colors.ripple.primary, borderless: false }}
        style={styles.reviewAction}
      >
        <Text style={[styles.link, { color: colors.accent }]}>Review</Text>
      </Pressable>
    </View>
  );
}

export default function AdminOrdersScreen() {
  const colors = useThemeColors();
  const bottomInset = useBottomInset();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [status, setStatus] = useState<OrderStatus | undefined>();
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const {
    data: orders, loading, loadingMore, error, reload, total, hasMore, loadMore,
  } = useAdminOrders({ status, query: debouncedQuery || undefined });
  const { listColumns } = useResponsive();

  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const listSubtitle = total > 0 ? `${time} · ${total} orders` : time;

  if (loading && orders.length === 0) {
    return (
      <Screen header={<ScreenHeader title="Orders" subtitle={listSubtitle} />}>
        <LoadingState label="Loading orders" />
      </Screen>
    );
  }
  if (error && orders.length === 0) {
    return (
      <Screen header={<ScreenHeader title="Orders" subtitle={time + ' · live'} />}>
        <ErrorState message={error} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen header={<ScreenHeader title="Orders" subtitle={listSubtitle} />}>
      <ResponsiveContainer sidebarAware style={styles.listContainer} innerStyle={styles.listInner}>
        <FlashList
          data={orders}
          key={'admin-orders-' + listColumns}
          keyExtractor={(order) => order.id}
          numColumns={listColumns}
          renderItem={({ item }) => <View style={styles.gridItem}><OrderRow order={item} /></View>}
          contentContainerStyle={[styles.container, { paddingBottom: bottomInset }]}
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <SearchBar value={query} onChangeText={setQuery} placeholder="Search order or customer" />
              <View style={styles.filters} accessibilityRole="radiogroup">
                {ORDER_FILTERS.map((filter) => {
                  const selected = status === filter.value;
                  return (
                    <Pressable
                      key={filter.label}
                      onPress={() => setStatus(filter.value)}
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
                        {filter.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {loading ? <LoadingState label="Updating orders" /> : null}
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              title="No orders found"
              message={status ? `No ${orderStatusLabel(status).toLowerCase()} orders match this search.` : debouncedQuery ? 'Try a different order number or customer name.' : 'Customer orders will appear here.'}
            />
          }
          ListFooterComponent={
            error ? <ErrorState message={error} onRetry={reload} />
              : loadingMore ? <LoadingState label="Loading more orders" />
                : null
          }
          onEndReached={!loading && hasMore ? loadMore : undefined}
          onEndReachedThreshold={0.4}
          showsVerticalScrollIndicator={false}
        />
      </ResponsiveContainer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  listContainer: { flex: 1 },
  listInner: { flex: 1 },
  container: { paddingTop: spacing.lg, paddingBottom: spacing.xl },
  listHeader: { gap: spacing.md, marginBottom: spacing.md },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  filter: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  filterText: { fontFamily: fontFamily.pjsSemiBold, fontSize: fontSize.caption, lineHeight: fontSize.caption * lineHeight.normal },
  gridItem: { flex: 1, minWidth: 0, marginBottom: spacing.md, paddingHorizontal: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  rowContent: { flex: 1, gap: spacing.xxs },
  orderNumber: { fontFamily: fontFamily.pjsSemiBold, fontSize: fontSize.subhead, lineHeight: fontSize.subhead * lineHeight.tight },
  customer: { fontFamily: fontFamily.pjsRegular, fontSize: fontSize.caption, lineHeight: fontSize.caption * lineHeight.normal },
  reviewAction: { minHeight: 40, minWidth: 56, justifyContent: 'center', alignItems: 'center', borderRadius: radius.md, paddingHorizontal: spacing.xs, overflow: 'hidden' },
  link: { fontFamily: fontFamily.pjsSemiBold, fontSize: fontSize.footnote, lineHeight: fontSize.footnote * lineHeight.normal },
});
