import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { CartLine, CartLineDraft, ProductCartLine, TicketCartLine, TicketTier } from '@/types';
import { MAX_PER_TIER, MAX_TICKETS_PER_ORDER } from '@/lib/constants';
import {
  cartCount,
  cartFee,
  cartLineKey,
  cartSubtotal,
  cartTotal,
  clampQuantity,
  maxPurchasable,
  reconcileCart,
  remaining,
} from '@/lib/inventory';

export type AddToCartResult = { ok: true; added: number } | { ok: false; message: string };

interface CartContextValue {
  lines: CartLine[];
  count: number;
  ticketCount: number;
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
  addLine: (line: CartLineDraft, quantity: number) => AddToCartResult;
  setQuantity: (lineKey: string, quantity: number) => void;
  removeLine: (lineKey: string) => void;
  clear: () => void;
  syncWithTiers: (tiers: TicketTier[]) => { dropped: string[]; reduced: string[] };
}

const CartContext = createContext<CartContextValue | null>(null);

/**
 * Cart state lives in memory only. It is intentionally not persisted: the
 * platform forbids client-side storage, and a cart is transient session state.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);

  const mergeLine = useCallback((key: string, line: CartLineDraft, added: number) => {
    setLines((current) => {
      const match = current.find((item) => cartLineKey(item) === key);
      if (match) {
        return current.map((item) =>
          cartLineKey(item) === key ? { ...item, ...line, quantity: item.quantity + added } : item,
        );
      }
      if (line.kind === 'ticket') {
        const newLine: TicketCartLine = { ...line, quantity: added };
        return [...current, newLine];
      }
      const newLine: ProductCartLine = { ...line, quantity: added };
      return [...current, newLine];
    });
  }, []);

  const addLine = useCallback(
    (line: CartLineDraft, quantity: number): AddToCartResult => {
      const key = cartLineKey(line);
      const existing = lines.find((item) => cartLineKey(item) === key);
      const inCart = existing?.quantity ?? 0;
      const max = maxPurchasable(line, inCart);
      const name = line.kind === 'ticket' ? line.tierName : line.productName;

      if (max <= 0) {
        return { ok: false, message: `${name} is sold out.` };
      }

      const ticketsInCart = lines.reduce(
        (sum, item) => sum + (item.kind === 'ticket' ? item.quantity : 0),
        0,
      );
      const roomInOrder = line.kind === 'ticket'
        ? MAX_TICKETS_PER_ORDER - ticketsInCart
        : Number.MAX_SAFE_INTEGER;
      if (line.kind === 'ticket' && roomInOrder <= 0) {
        return { ok: false, message: `Orders are capped at ${MAX_TICKETS_PER_ORDER} tickets.` };
      }
      const added = Math.min(quantity, max, roomInOrder);
      if (added <= 0) {
        return {
          ok: false,
          message: line.kind === 'ticket'
            ? `You already have the last ${name} tickets in your cart.`
            : `You already have the last ${name} in your cart.`,
        };
      }
      mergeLine(key, line, added);
      return { ok: true, added };
    },
    [lines, mergeLine],
  );

  const setQuantity = useCallback((lineKey: string, quantity: number) => {
    setLines((current) =>
      current.flatMap((line) => {
        if (cartLineKey(line) !== lineKey) return [line];
        const max = Math.min(remaining(line), MAX_PER_TIER);
        const next = clampQuantity(quantity, max);
        return next === 0 ? [] : [{ ...line, quantity: next }];
      }),
    );
  }, []);

  const removeLine = useCallback((lineKey: string) => {
    setLines((current) => current.filter((line) => cartLineKey(line) !== lineKey));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const syncWithTiers = useCallback(
    (tiers: TicketTier[]) => {
      const result = reconcileCart(lines, tiers);
      setLines(result.lines);
      return { dropped: result.dropped, reduced: result.reduced };
    },
    [lines],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      count: cartCount(lines),
      ticketCount: lines.reduce(
        (sum, line) => sum + (line.kind === 'ticket' ? line.quantity : 0),
        0,
      ),
      subtotalCents: cartSubtotal(lines),
      feeCents: cartFee(lines),
      totalCents: cartTotal(lines),
      addLine,
      setQuantity,
      removeLine,
      clear,
      syncWithTiers,
    }),
    [lines, addLine, setQuantity, removeLine, clear, syncWithTiers],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used inside <CartProvider>.');
  }
  return context;
}
