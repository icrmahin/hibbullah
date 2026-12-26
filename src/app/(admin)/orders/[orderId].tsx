/* eslint-disable react-hooks/set-state-in-effect -- data fetching and derived state sync require setState inside effects */
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { goBack } from '@/utils/navigation';
import Screen from '../../../components/common/Screen';
import ScreenHeader from '../../../components/common/ScreenHeader';
import ResponsiveContainer from '../../../components/common/ResponsiveContainer';
import Button from '../../../components/common/Button';
import EmptyState from '../../../components/common/EmptyState';
import LoadingState from '../../../components/common/LoadingState';
import ErrorState from '../../../components/common/ErrorState';
import StatusBadge from '../../../components/common/StatusBadge';
import OrderTimeline from '../../../components/orders/OrderTimeline';
import { useThemeColors } from '../../../providers/ThemeProvider';
import { useBottomInset } from '../../../hooks/useBottomInset';
import { useConfirm } from '../../../hooks/useConfirm';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import spacing from '../../../constants/spacing';
import { fontFamily, fontSize, lineHeight } from '../../../constants/typography';
import { fetchAdminOrderById, updateOrderStatus } from '../../../services/admin';
import type { Order, OrderStatus } from '../../../types/order';
import { orderStatusLabel, paymentMethodLabel } from '../../../utils/displayLabels';
import { formatCurrency } from '../../../utils/currency';
import { formatDateTime } from '../../../utils/date';
import { normalizeError } from '../../../utils/errorHandling';
import { radius } from '../../../constants/sizes';
import { statusTone } from '../../../utils/statusTone';
import { generateAndShareInvoice } from '../../../lib/invoice';

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['OUT_FOR_DELIVERY', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  // No DELIVERED -> RETURNED: that transition restocked nothing and skewed
  // profit. Items coming back go through return requests instead.
  DELIVERED: [],
  CANCELLED: [],
  RETURNED: [],
};

const toneForStatus = statusTone;

/** One level deep: fall back to the admin dashboard when there is nothing to pop. */
const onBack = () => goBack('/(admin)');

export default function AdminOrderDetailScreen() {
  const colors = useThemeColors();
  const bottomInset = useBottomInset();
  const params = useLocalSearchParams<{ orderId: string }>();
  const orderId = params.orderId as string;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [invoiceGenerating, setInvoiceGenerating] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const { confirm, confirmDialogProps } = useConfirm();

  // FIX: load was created inline each render while the effect only listed orderId —
  // react-hooks/exhaustive-deps flagged the missing load. Memoized on orderId.
  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminOrderById(orderId);
      setOrder(data);
    } catch (e) {
      setError(normalizeError(e).message);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleTransition = async (next: OrderStatus) => {
    if (!order || updating) return;

    if (next === 'CANCELLED') {
      // Cancelling restocks every line and has no outgoing transition, so a
      // mis-tap cannot be undone from this screen. Confirm it explicitly.
      const ok = await confirm({
        title: 'Cancel this order?',
        message: `Order #${order.orderNumber} will be cancelled and its items returned to stock. This cannot be undone here.`,
        confirmLabel: 'Cancel order',
        cancelLabel: 'Keep order',
        destructive: true,
      });
      if (!ok) return;
    }

    setUpdating(next);
    setActionError(null);
    try {
      await updateOrderStatus(order.id, next);
      await load();
    } catch (e) {
      setActionError(normalizeError(e).message);
    } finally {
      setUpdating(null);
    }
  };

  const handleDownloadInvoice = async () => {
    if (!order) return;
    setInvoiceError(null);
    setInvoiceGenerating(true);
    try {
      await generateAndShareInvoice(order);
    } catch (e) {
      setInvoiceError(e instanceof Error ? e.message : 'Could not generate the invoice.');
    } finally {
      setInvoiceGenerating(false);
    }
  };

  if (loading) {
    return (
      <Screen header={<ScreenHeader title="Order" subtitle="Review order details" onBack={onBack} />}>
        <LoadingState label="Loading order" />
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen header={<ScreenHeader title="Order" subtitle="Review order details" onBack={onBack} />}>
        <ErrorState message={error} onRetry={load} />
      </Screen>
    );
  }
  if (!order) {
    return (
      <Screen header={<ScreenHeader title="Order" subtitle="Review order details" onBack={onBack} />}>
        <EmptyState title="Order not found" message="This order may have been removed." actionLabel="Back to orders" onAction={() => goBack()} />
      </Screen>
    );
  }

  const nextStatuses = TRANSITIONS[order.status] || [];

  return (
    <Screen header={<ScreenHeader title={order.orderNumber} subtitle="Review order details" onBack={onBack} />}>
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: bottomInset }]}>
        <ResponsiveContainer sidebarAware maxWidth={960}>
        <View style={[styles.card, { backgroundColor: colors.backgroundAlt }]}>
          <Text style={[styles.customer, { color: colors.text }]}>{order.customerName}</Text>
          <StatusBadge label={orderStatusLabel(order.status)} tone={toneForStatus(order.status)} />
          <Text style={[styles.meta, { color: colors.textMuted }]}>Placed: {formatDateTime(order.createdAt)}</Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>Total: {formatCurrency(order.total)} · Subtotal {formatCurrency(order.subtotal)} · Discount {formatCurrency(order.discount)} · Delivery {formatCurrency(order.deliveryFee)}</Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>Address: {order.address}</Text>
          {order.customerNote ? (
            <Text style={[styles.meta, { color: colors.textMuted }]}>Customer note: {order.customerNote}</Text>
          ) : null}
          <Text style={[styles.meta, { color: colors.textMuted }]}>Payment: {paymentMethodLabel(order.paymentMethod)}</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.backgroundAlt }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Products</Text>
          {order.items.length === 0 ? (
            <Text style={[styles.meta, { color: colors.textMuted }]}>No items.</Text>
          ) : (
            order.items.map((item) => (
              <View key={item.id} style={styles.row}>
                <Text style={[styles.itemName, { color: colors.text }]}>{item.productName}</Text>
                <Text style={[styles.itemMeta, { color: colors.textMuted }]}>{item.quantity} × {formatCurrency(item.unitPrice)} · {formatCurrency(item.total)}</Text>
              </View>
            ))
          )}
        </View>

        <View style={[styles.card, { backgroundColor: colors.backgroundAlt }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Timeline</Text>
          <OrderTimeline steps={order.timeline || []} />
        </View>
        </ResponsiveContainer>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.borderSoft, backgroundColor: colors.background }]}>
        {invoiceError ? (
          <Text style={[styles.actionError, { color: colors.danger }]}>{invoiceError}</Text>
        ) : null}
        <Button
          title={invoiceGenerating ? "Generating invoice..." : "Download Invoice"}
          onPress={handleDownloadInvoice}
          loading={invoiceGenerating}
          fullWidth
        />
        {actionError ? <Text style={[styles.actionError, { color: colors.danger }]}>{actionError}</Text> : null}
        {nextStatuses.length === 0 ? (
          <Text style={[styles.meta, { color: colors.textMuted, textAlign: 'center' }]}>No further transitions for {orderStatusLabel(order.status)}</Text>
        ) : (
          nextStatuses.map((next) => (
            <Button
              key={next}
              title={next === 'CANCELLED' ? 'Cancel order' : next === 'CONFIRMED' ? 'Confirm order' : next === 'PROCESSING' ? 'Mark processing' : next === 'OUT_FOR_DELIVERY' ? 'Out for delivery' : next === 'DELIVERED' ? 'Mark delivered' : orderStatusLabel(next)}
              variant={next === 'CANCELLED' ? 'secondary' : 'primary'}
              onPress={() => handleTransition(next)}
              loading={updating === next}
              disabled={!!updating}
              fullWidth
            />
          ))
        )}
      </View>
      <ConfirmDialog {...confirmDialogProps} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: spacing.lg, gap: spacing.lg },
  card: { borderRadius: radius.lg, padding: spacing.lg },
  // The customer's name is a name, not a heading: Sora at name scale, one step above the
  // section titles below it.
  customer: {
    fontFamily: fontFamily.soraSemiBold,
    fontSize: fontSize.body,
    lineHeight: fontSize.body * lineHeight.tight,
    letterSpacing: -0.2,
    marginBottom: spacing.sm,
  },
  meta: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.footnote,
    lineHeight: fontSize.footnote * lineHeight.normal,
    marginTop: spacing.sm,
  },
  sectionTitle: {
    fontFamily: fontFamily.soraSemiBold,
    fontSize: fontSize.subhead,
    lineHeight: fontSize.subhead * lineHeight.tight,
    letterSpacing: -0.2,
    marginBottom: spacing.md,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm, gap: spacing.sm },
  itemName: {
    fontFamily: fontFamily.pjsSemiBold,
    fontSize: fontSize.subhead,
    lineHeight: fontSize.subhead * lineHeight.normal,
    flex: 1,
  },
  itemMeta: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.footnote,
    lineHeight: fontSize.footnote * lineHeight.normal,
  },
  footer: { padding: spacing.lg, gap: spacing.md, borderTopWidth: 1 },
  actionError: {
    fontFamily: fontFamily.pjsRegular,
    fontSize: fontSize.caption,
    lineHeight: fontSize.caption * lineHeight.normal,
    textAlign: 'center',
  },
});
