import { describe, expect, it } from 'vitest';
import {
  cartCount,
  cartFee,
  cartSubtotal,
  cartTotal,
  clampQuantity,
  maxPurchasable,
  reconcileCart,
  remaining,
  stockState,
} from '@/lib/inventory';
import { BOOKING_FEE_CENTS, MAX_PER_TIER } from '@/lib/constants';
import type { CartLine } from '@/types';

const line = (overrides: Partial<CartLine> = {}): CartLine => ({
  kind: 'ticket',
  tierId: 'tier-1',
  eventId: 'event-1',
  eventSlug: 'neo-tokyo-nightfall',
  eventTitle: 'Neo Tokyo Nightfall',
  tierName: 'General Admission',
  unitPriceCents: 4500,
  quantity: 2,
  capacity: 100,
  sold: 90,
  ...overrides,
});

describe('remaining', () => {
  it('subtracts sold from capacity', () => {
    expect(remaining({ capacity: 100, sold: 40 })).toBe(60);
  });

  it('never returns a negative number when data drifts', () => {
    expect(remaining({ capacity: 10, sold: 14 })).toBe(0);
  });
});

describe('stockState', () => {
  it('reports sold out at zero', () => {
    expect(stockState({ capacity: 10, sold: 10 })).toBe('sold-out');
  });

  it('reports low stock at or below the threshold', () => {
    expect(stockState({ capacity: 100, sold: 75 })).toBe('low');
    expect(stockState({ capacity: 100, sold: 99 })).toBe('low');
  });

  it('reports available above the threshold', () => {
    expect(stockState({ capacity: 100, sold: 74 })).toBe('available');
  });
});

describe('maxPurchasable', () => {
  it('caps at the per-tier limit', () => {
    expect(maxPurchasable({ capacity: 500, sold: 0 })).toBe(MAX_PER_TIER);
  });

  it('respects remaining stock below the limit', () => {
    expect(maxPurchasable({ capacity: 10, sold: 7 })).toBe(3);
  });

  it('subtracts what is already in the cart', () => {
    expect(maxPurchasable({ capacity: 10, sold: 7 }, 2)).toBe(1);
  });

  it('returns zero when the cart already holds the remaining stock', () => {
    expect(maxPurchasable({ capacity: 10, sold: 7 }, 3)).toBe(0);
  });

  it('returns zero for a sold-out tier', () => {
    expect(maxPurchasable({ capacity: 10, sold: 10 })).toBe(0);
  });
});

describe('clampQuantity', () => {
  it('floors and clamps into range', () => {
    expect(clampQuantity(3.9, 5)).toBe(3);
    expect(clampQuantity(-2, 5)).toBe(0);
    expect(clampQuantity(99, 5)).toBe(5);
  });

  it('treats non-finite input as zero', () => {
    expect(clampQuantity(Number.NaN, 5)).toBe(0);
  });
});

describe('cart totals', () => {
  it('sums quantities and line totals', () => {
    const lines = [line(), line({ tierId: 'tier-2', unitPriceCents: 12000, quantity: 1 })];
    expect(cartCount(lines)).toBe(3);
    expect(cartSubtotal(lines)).toBe(4500 * 2 + 12000);
  });

  it('charges one booking fee per order, not per line', () => {
    const lines = [line(), line({ tierId: 'tier-2' })];
    expect(cartFee(lines)).toBe(BOOKING_FEE_CENTS);
    expect(cartTotal(lines)).toBe(cartSubtotal(lines) + BOOKING_FEE_CENTS);
  });

  it('charges no fee for an empty cart', () => {
    expect(cartFee([])).toBe(0);
    expect(cartTotal([])).toBe(0);
  });

  it('charges no booking fee for product-only carts', () => {
    const product: CartLine = {
      kind: 'product',
      productId: 'product-1',
      productSlug: 'space-opera-1',
      productName: 'Space Opera #1',
      category: 'comics',
      unitPriceCents: 1200,
      quantity: 2,
      stockQuantity: 20,
    };
    expect(cartFee([product])).toBe(0);
    expect(cartTotal([product])).toBe(2400);
  });

  it('charges the ticket booking fee on a mixed cart', () => {
    const product: CartLine = {
      kind: 'product',
      productId: 'product-1',
      productSlug: 'space-opera-1',
      productName: 'Space Opera #1',
      category: 'comics',
      unitPriceCents: 1200,
      quantity: 1,
      stockQuantity: 20,
    };
    expect(cartFee([line(), product])).toBe(BOOKING_FEE_CENTS);
  });
});

describe('reconcileCart', () => {
  it('drops lines whose tier disappeared', () => {
    const result = reconcileCart([line()], []);
    expect(result.lines).toHaveLength(0);
    expect(result.dropped).toEqual(['General Admission']);
  });

  it('drops lines whose tier sold out', () => {
    const result = reconcileCart([line()], [{ id: 'tier-1', capacity: 100, sold: 100 }]);
    expect(result.lines).toHaveLength(0);
    expect(result.dropped).toEqual(['General Admission']);
  });

  it('reduces quantity to the remaining stock and reports it', () => {
    const result = reconcileCart([line({ quantity: 6 })], [{ id: 'tier-1', capacity: 100, sold: 98 }]);
    expect(result.lines[0].quantity).toBe(2);
    expect(result.reduced).toEqual(['General Admission']);
    expect(result.dropped).toEqual([]);
  });

  it('refreshes capacity and sold snapshots on kept lines', () => {
    const result = reconcileCart([line()], [{ id: 'tier-1', capacity: 120, sold: 20 }]);
    expect(result.lines[0]).toMatchObject({ capacity: 120, sold: 20, quantity: 2 });
    expect(result.reduced).toEqual([]);
  });

  it('leaves a healthy cart untouched', () => {
    const result = reconcileCart([line()], [{ id: 'tier-1', capacity: 100, sold: 10 }]);
    expect(result.lines[0].quantity).toBe(2);
    expect(result.dropped).toEqual([]);
    expect(result.reduced).toEqual([]);
  });
});
