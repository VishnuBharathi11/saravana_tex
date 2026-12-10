import type { Order } from "@/types";

export const ORDER_STATUS_RANK: Record<string, number> = {
  Pending: 1,
  Draft: 1,
  Confirmed: 2,
  Processing: 2,
  Packed: 2,
  Dispatched: 2,
  Delivered: 2,
  Cancel: 3,
  Cancelled: 3,
};

export function displayOrderStatus(status: string): string {
  if (status === "Cancelled") return "Cancel";
  if (status === "Draft") return "Pending";
  return status;
}

export function compareOrdersByStatusAndDate(a: Order, b: Order): number {
  const statusDifference =
    (ORDER_STATUS_RANK[displayOrderStatus(a.status)] ?? 4) -
    (ORDER_STATUS_RANK[displayOrderStatus(b.status)] ?? 4);

  if (statusDifference !== 0) return statusDifference;
  return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
}
