import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import Screen from "../../../components/common/Screen";
import ScreenHeader from "../../../components/common/ScreenHeader";
import EmptyState from "../../../components/common/EmptyState";
import ErrorState from "../../../components/common/ErrorState";
import LoadingState from "../../../components/common/LoadingState";
import OrderCard from "../../../components/orders/OrderCard";
import spacing from "../../../constants/spacing";
import { useResponsive } from "../../../hooks/useResponsive";
import { useBottomInset } from "../../../hooks/useBottomInset";
import { useOrders } from "../../../hooks/useOrders";

export default function CustomerOrdersScreen() {
  const bottomInset = useBottomInset();
  const { orders, loading, loadingMore, error, hasMore, reload, loadMore } = useOrders();
  // One-up on a phone, growing to three on a desktop — see `useResponsive` for why this
  // is not the product grid's `columns`. A hook, so it belongs with the others and not
  // below the loading and error returns.
  const { listColumns } = useResponsive();

  if (loading) {
    return (
      <Screen header={<ScreenHeader title="Your Orders" />}>
        <LoadingState label="Loading your orders" />
      </Screen>
    );
  }

  if (error && orders.length === 0) {
    return (
      <Screen header={<ScreenHeader title="Your Orders" />}>
        <ErrorState title="Could not load your orders" message={error} onRetry={reload} />
      </Screen>
    );
  }

  if (orders.length === 0) {
    return (
      <Screen header={<ScreenHeader title="Your Orders" subtitle="No orders yet" />}>
        <EmptyState
          title="No orders yet"
          message="Your deliveries will appear here. Customer controls: view & track only."
          actionLabel="Browse"
          onAction={() => router.push("/(customer)/(tabs)/products")}
          icon="receipt-long"
        />
      </Screen>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          title="Your Orders"
          subtitle={hasMore
            ? `Showing ${orders.length} deliveries`
            : `Track ${orders.length} ${orders.length === 1 ? "delivery" : "deliveries"} · customer view`}
        />
      }
    >
      <FlashList
        data={orders}
        key={`customer-orders-${listColumns}`}
        keyExtractor={(order) => order.id}
        numColumns={listColumns}
        renderItem={({ item }) => (
          <View style={styles.gridItem}>
            <OrderCard
              order={item}
              onPress={(order) =>
                router.push({
                  pathname: "/(customer)/order/[orderId]",
                  params: { orderId: order.id },
                })
              }
            />
          </View>
        )}
        contentContainerStyle={[styles.container, { paddingBottom: bottomInset }]}
        ListFooterComponent={
          error ? <ErrorState message={error} onRetry={reload} />
            : loadingMore ? <LoadingState label="Loading more orders" />
              : null
        }
        onEndReached={hasMore ? loadMore : undefined}
        onEndReachedThreshold={0.4}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  // FlashList v2 has no columnWrapperStyle; cell padding is the half-gutter.
  gridItem: { flex: 1, minWidth: 0, marginBottom: spacing.md, paddingHorizontal: spacing.xs },

});
