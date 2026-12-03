import { BOOKING_FEE_CENTS, LOW_STOCK_THRESHOLD, MAX_PER_TIER } from './constants';
import type { CartLine, CartLineDraft } from '@/types';

export type StockState = 'sold-out' | 'low' | 'available';

interface TicketStockShape {
  capacity: number;
  sold: number;
}

interface ProductStockShape {
  stockQuantity: number;
}

/** Tickets still available on a tier. Never negative, even if data drifts. */
export function remaining(stock: TicketStockShape | ProductStockShape): number {
  if ('stockQuantity' in stock) return Math.max(0, stock.stockQuantity);
  return Math.max(0, stock.capacity - stock.sold);
}

export function stockState(stock: TicketStockShape | ProductStockShape): StockState {
  const left = remaining(stock);
  if (left === 0) return 'sold-out';
  if (left <= LOW_STOCK_THRESHOLD) return 'low';
  return 'available';
}

/** How many more of this tier a buyer may add, accounting for what is already in the cart. */
export function maxPurchasable(stock: TicketStockShape | ProductStockShape, inCart = 0): number {
  return Math.max(0, Math.min(remaining(stock) - inCart, MAX_PER_TIER));
}

export function clampQuantity(quantity: number, max: number): number {
  if (!Number.isFinite(quantity)) return 0;
  return Math.max(0, Math.min(Math.floor(quantity), max));
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);
}

export function cartFee(lines: CartLine[]): number {
  return lines.some((line) => line.kind === 'ticket') ? BOOKING_FEE_CENTS : 0;
}

export function cartTotal(lines: CartLine[]): number {
  return cartSubtotal(lines) + cartFee(lines);
}

/**
 * Reconcile a cart against fresh tier data. Returns what changed so the UI can
 * explain why a line vanished or shrank after a stock conflict.
 */
export function reconcileCart(
  lines: CartLine[],
  tiers: { id: string; capacity: number; sold: number }[],
): { lines: CartLine[]; dropped: string[]; reduced: string[] } {
  const byId = new Map(tiers.map((tier) => [tier.id, tier]));
  const dropped: string[] = [];
  const reduced: string[] = [];
  const next: CartLine[] = [];

  for (const line of lines) {
    if (line.kind === 'product') {
      next.push(line);
      continue;
    }
    const tier = byId.get(line.tierId);
    if (!tier) {
      dropped.push(line.tierName);
      continue;
    }
    const available = remaining(tier);
    if (available === 0) {
      dropped.push(line.tierName);
      continue;
    }
    const quantity = Math.min(line.quantity, available, MAX_PER_TIER);
    if (quantity < line.quantity) {
      reduced.push(line.tierName);
    }
    next.push({ ...line, capacity: tier.capacity, sold: tier.sold, quantity });
  }

  return { lines: next, dropped, reduced };
}

export function cartLineKey(line: CartLine | CartLineDraft): string {
  return line.kind === 'ticket' ? `ticket:${line.tierId}` : `product:${line.productId}`;
}

export function cartLineName(line: CartLine): string {
  return line.kind === 'ticket' ? line.tierName : line.productName;
}
