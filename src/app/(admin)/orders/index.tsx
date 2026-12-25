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
import type { Order } from '../../../types/order';

/** One order row — defined once and shared by the grid and the list branch. */
function OrderRow({ order }: { order: Order }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.row, { backgroundColor: colors.backgroundAlt }]}>
      <View style={styles.rowContent}>
        <Text style={[styles.orderNumber, { color: colors.text }]}>{order.orderNumber}</Text>
        <Text style={[styles.customer, { color: colors.textMuted }]}>{order.customerName}</Text>
      </View>
      <StatusBadge
        label={orderStatusLabel(order.status)}
        tone={statusTone(order.status)}
      />
      <Pressable
        onPress={() =>
          router.push({ pathname: '/(admin)/orders/[orderId]', params: { orderId: order.id } })
        }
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
  const bottomInset = useBottomInset();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const {
    data: orders, loading, loadingMore, error, reload, total, hasMore, loadMore,
  } = useAdminOrders({ query: debouncedQuery || undefined });
  // One-up on a phone, growing to three on a desktop — see `useResponsive` for why this
  // is not the product grid's `columns`.
  const { listColumns } = useResponsive();

  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  // The count is only worth showing when there is something to count: on the first pass
  // through the loading branch the list is empty, so `${orders.length} total` always read
  // "0 total". The error branch keeps its own "live" subtitle.
  const listSubtitle = total > 0 ? time + ' · ' + total + ' orders' : time;

  if (loading && orders.length === 0) {
    return (
      <Screen
        header={
          <ScreenHeader
            title="Orders"
            subtitle={total > 0 ? time + ' · ' + total + ' total' : time}
          />
        }
      >
        <LoadingState label="Loading orders" />
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen header={<ScreenHeader title="Orders" subtitle={`${time} · live`} />}>
        <ErrorState message={error} onRetry={reload} />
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
          renderItem={({ item }) => (
            <View style={styles.gridItem}>
              <OrderRow order={item} />
            </View>
          )}
          columnWrapperStyle={listColumns > 1 ? styles.grid : undefined}
          contentContainerStyle={styles.container}
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <SearchBar
                value={query}
                onChangeText={setQuery}
                placeholder="Search order or customer"
              />
              {loading ? <LoadingState label="Updating orders" /> : null}
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              title="No orders found"
              message={
                debouncedQuery
                  ? "Try a different order number or customer name."
                  : "Customer orders will appear here."
              }
            />
          }
          ListFooterComponent={
            loadingMore ? <LoadingState label="Loading more orders" /> : null
          }
          onEndReached={!loading && hasMore ? loadMore : undefined}
          onEndReachedThreshold={0.4}
          showsVerticalScrollIndicator={false}
        />
      </ResponsiveContainer>
    </Screen>
  );
const styles = StyleSheet.create({
  listContainer: { flex: 1 },
  listInner: { flex: 1 },
  container: { paddingTop: spacing.lg, paddingBottom: spacing.xl },
  listHeader: { gap: spacing.md, marginBottom: spacing.md },
  grid: { flexDirection: 'row', gap: spacing.md },
  gridItem: { flex: 1, minWidth: 0, marginBottom: spacing.md },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowContent: { flex: 1, gap: spacing.xxs },
  orderNumber: {
    fontFamily: fontFamily.pjsSemiBold,
    fontSize: fontSize.subhead,
    lineHeight: fontSize.subhead * lineHeight.tight,
  },
  customer: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.caption,
    lineHeight: fontSize.caption * lineHeight.normal,
  },
  reviewAction: { minHeight: 40, minWidth: 56, justifyContent: 'center', alignItems: 'center', borderRadius: radius.md, paddingHorizontal: spacing.xs, overflow: 'hidden' },
  link: {
    fontFamily: fontFamily.pjsSemiBold,
    fontSize: fontSize.footnote,
    lineHeight: fontSize.footnote * lineHeight.normal,
  },
});
