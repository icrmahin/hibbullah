export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED";

export type OrderItem = {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  /** Original pre-discount unit price captured when the order is placed. */
  originalUnitPrice?: number;
  /**
   * Discount percentage captured when the order is placed. Optional because
   * rows read before the snapshot columns existed (or through a select that
   * did not include them) genuinely do not know it; PDF builders must show
   * "unknown" for those instead of inventing a zero discount. A stored `0`
   * is a real zero discount and renders as `0%`.
   */
  discountPercent?: number;
  /** True only when the order line captured its discount snapshot at creation. */
  discountSnapshotKnown?: boolean;
  total: number;
};

export type Order = {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  createdAt: string;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  paymentMethod: "CASH_ON_DELIVERY";
  address: string;
  /** What the customer asked us to know about this delivery, when they left one. */
  customerNote?: string;
  items: OrderItem[];
  timeline: { label: string; time: string; note?: string }[];
};
