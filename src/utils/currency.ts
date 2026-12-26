import { config } from "../constants/config";

/** Round a money value once to the database's two-decimal currency scale. */
export const roundMoney = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

const moneyToCents = (value: number): number =>
  Math.round((Number.isFinite(value) ? value : 0) * 100);

const centsToMoney = (cents: number): number => cents / 100;

export const formatCurrency = (value: number): string =>
  `${config.currencySymbol}${roundMoney(value).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const calculateDiscount = (
  price: number,
  discountPercent: number,
): number => {
  const safePercent = Number.isFinite(discountPercent)
    ? Math.min(Math.max(discountPercent, 0), 100)
    : 0;
  return centsToMoney(Math.round(moneyToCents(price) * safePercent / 100));
};

/** Price after a percentage off, rounded to the two-decimal amount stored in PostgreSQL. */
export const getSalePrice = (price: number, discountPercent: number): number => {
  const originalCents = moneyToCents(price);
  const savingCents = moneyToCents(calculateDiscount(price, discountPercent));
  return centsToMoney(Math.max(0, originalCents - savingCents));
};

/**
 * A discount is displayable only when the regular price and percentage
 * mathematically reproduce the stored payable price at two-decimal precision.
 * This keeps old/inconsistent product rows from advertising a false saving.
 */
export const hasValidDiscount = (
  payablePrice: number,
  regularPrice?: number | null,
  discountPercent?: number | null,
): boolean => {
  if (
    regularPrice == null ||
    !Number.isFinite(regularPrice) ||
    !Number.isInteger(discountPercent) ||
    discountPercent! <= 0 ||
    discountPercent! > 100
  ) return false;

  const regular = roundMoney(regularPrice);
  const payable = roundMoney(payablePrice);
  return regular > payable && getSalePrice(regular, discountPercent!) === payable;
};

/**
 * Calculate gross basket value and the actual savings from the two prices the
 * product carries. Price is already the payable unit price; never apply the
 * percentage a second time here.
 */
export const sumBasket = (
  lines: { price: number; originalPrice?: number | null; discountPercent?: number | null; quantity: number }[],
): { subtotal: number; discount: number } => {
  let subtotalCents = 0;
  let discountCents = 0;

  for (const line of lines) {
    const finalCents = moneyToCents(line.price);
    const originalCents = hasValidDiscount(line.price, line.originalPrice, line.discountPercent)
      ? moneyToCents(line.originalPrice!)
      : finalCents;
    const grossCents = Math.max(finalCents, originalCents);
    const quantity = Number.isInteger(line.quantity) && line.quantity > 0
      ? line.quantity
      : 0;

    subtotalCents += grossCents * quantity;
    discountCents += (grossCents - finalCents) * quantity;
  }

  return {
    subtotal: centsToMoney(subtotalCents),
    discount: centsToMoney(discountCents),
  };
};

/** Shared summary used by both the cart fetch and the live cart provider. */
export const summarizeBasket = (
  lines: { price: number; originalPrice?: number | null; discountPercent?: number | null; quantity: number }[],
  deliveryFee: number,
) => {
  const { subtotal, discount } = sumBasket(lines);
  const safeDeliveryFee = roundMoney(deliveryFee);
  return {
    subtotal,
    discount,
    deliveryFee: safeDeliveryFee,
    total: roundMoney(subtotal - discount + safeDeliveryFee),
  };
};

/**
 * Parse money typed on numeric keyboards across English and Bangla locales.
 * A single comma followed by one or two digits is treated as a decimal
 * separator; comma grouping is otherwise removed. Values are kept as text in
 * the form and converted only at validation/submission time.
 */
export function parseMoneyInput(input: string): number | null {
  const banglaDigits = "০১২৩৪৫৬৭৮৯";
  const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
  let normalized = input
    .trim()
    .replace(/[০-৯]/g, (digit) => String(banglaDigits.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arabicDigits.indexOf(digit)))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");

  if (!normalized) return null;

  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/,/g, "");
  } else if (normalized.includes(",")) {
    const parts = normalized.split(",");
    if (parts.length === 2 && parts[1].length > 0 && parts[1].length <= 2) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = normalized.replace(/,/g, "");
    }
  }

  if (normalized.startsWith(".")) normalized = `0${normalized}`;
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value > 9_999_999_999.99) return null;
  return Math.round(value * 100) / 100;
}
