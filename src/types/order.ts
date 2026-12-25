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
  discountPercent: number;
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
