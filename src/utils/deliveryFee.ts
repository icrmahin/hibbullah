import { INSIDE_DHAKA_DISTRICT } from "../constants/districts";

/** Delivery is free regardless of district. */
export function deliveryFeeForDistrict(_district?: string | null): number {
  return 0;
}

/** The checkout quote before an address is selected. */
export function lowestDeliveryFee(): number {
  return 0;
}

export { INSIDE_DHAKA_DISTRICT };
