import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CartProvider, useCart } from '@/contexts/CartContext';
import { BOOKING_FEE_CENTS, MAX_PER_TIER } from '@/lib/constants';
import type { ProductCartLine, TicketCartLine, TicketTier } from '@/types';

const baseLine: Omit<TicketCartLine, 'quantity'> = {
  kind: 'ticket',
  tierId: 'tier-1',
  eventId: 'event-1',
  eventSlug: 'neo-tokyo-nightfall',
  eventTitle: 'Neo Tokyo Nightfall',
  tierName: 'General Admission',
  unitPriceCents: 4500,
  capacity: 100,
  sold: 90,
};

const soldOutLine: Omit<TicketCartLine, 'quantity'> = {
  ...baseLine,
  tierId: 'tier-2',
  tierName: 'VIP',
  unitPriceCents: 12000,
  capacity: 10,
  sold: 10,
};

const secondTierLine: Omit<TicketCartLine, 'quantity'> = {
  ...baseLine,
  tierId: 'tier-3',
  tierName: 'Weekend badge',
};

const productLine: Omit<ProductCartLine, 'quantity'> = {
  kind: 'product',
  productId: 'product-1',
  productSlug: 'space-opera-1',
  productName: 'Space Opera #1',
  category: 'comics',
  unitPriceCents: 1200,
  stockQuantity: 50,
};

function tier(overrides: Partial<TicketTier>): TicketTier {
  return {
    id: 'tier-1',
    eventId: 'event-1',
    name: 'General Admission',
    description: '',
    priceCents: 4500,
    capacity: 100,
    sold: 90,
    kind: 'admission',
    sortOrder: 0,
    ...overrides,
  };
}

let lastAdd: { ok: boolean; added?: number; message?: string } | null = null;

function Harness() {
  const cart = useCart();
  return (
    <div>
      <output data-testid="count">{cart.count}</output>
      <output data-testid="ticket-count">{cart.ticketCount}</output>
      <output data-testid="subtotal">{cart.subtotalCents}</output>
      <output data-testid="fee">{cart.feeCents}</output>
      <output data-testid="total">{cart.totalCents}</output>
      <output data-testid="lines">
        {cart.lines.map((line) =>
          line.kind === 'ticket'
            ? `${line.tierId}:${line.quantity}`
            : `${line.productId}:${line.quantity}`,
        ).join(',')}
      </output>
      <button type="button" onClick={() => (lastAdd = cart.addLine(baseLine, 2))}>
        add-two
      </button>
      <button type="button" onClick={() => (lastAdd = cart.addLine(baseLine, 9))}>
        add-nine
      </button>
      <button type="button" onClick={() => (lastAdd = cart.addLine(soldOutLine, 1))}>
        add-sold-out
      </button>
      <button type="button" onClick={() => (lastAdd = cart.addLine(productLine, 3))}>
        add-product
      </button>
      <button type="button" onClick={() => (lastAdd = cart.addLine(secondTierLine, 20))}>
        add-second-tier
      </button>
      <button type="button" onClick={() => cart.setQuantity('ticket:tier-1', 99)}>
        set-ninety-nine
      </button>
      <button type="button" onClick={() => cart.removeLine('ticket:tier-1')}>
        remove
      </button>
      <button type="button" onClick={() => cart.clear()}>
        clear
      </button>
      <button type="button" onClick={() => cart.syncWithTiers([tier({ sold: 95 })])}>
        sync
      </button>
    </div>
  );
}

function renderCart() {
  return render(
    <CartProvider>
      <Harness />
    </CartProvider>,
  );
}

beforeEach(() => {
  lastAdd = null;
});

describe('CartContext', () => {
  it('starts empty with no booking fee', () => {
    renderCart();
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    expect(screen.getByTestId('fee')).toHaveTextContent('0');
    expect(screen.getByTestId('total')).toHaveTextContent('0');
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('0');
  });

  it('adds a line and charges one booking fee', () => {
    renderCart();
    fireEvent.click(screen.getByText('add-two'));

    expect(lastAdd).toMatchObject({ ok: true, added: 2 });
    expect(screen.getByTestId('count')).toHaveTextContent('2');
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('2');
    expect(screen.getByTestId('subtotal')).toHaveTextContent(String(4500 * 2));
    expect(screen.getByTestId('fee')).toHaveTextContent(String(BOOKING_FEE_CENTS));
    expect(screen.getByTestId('total')).toHaveTextContent(String(4500 * 2 + BOOKING_FEE_CENTS));
  });

  it('merges repeat adds and caps the line at the per-tier limit', () => {
    renderCart();
    fireEvent.click(screen.getByText('add-two'));
    fireEvent.click(screen.getByText('add-nine'));

    expect(lastAdd).toMatchObject({ ok: true, added: MAX_PER_TIER - 2 });
    expect(screen.getByTestId('count')).toHaveTextContent(String(MAX_PER_TIER));
    expect(screen.getByTestId('lines')).toHaveTextContent(`tier-1:${MAX_PER_TIER}`);
  });

  it('rejects a sold-out tier without touching the cart', () => {
    renderCart();
    fireEvent.click(screen.getByText('add-sold-out'));

    expect(lastAdd?.ok).toBe(false);
    expect(lastAdd?.message).toMatch(/sold out/i);
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });

  it('adds products without a booking fee or increasing the ticket count', () => {
    renderCart();
    fireEvent.click(screen.getByText('add-product'));

    expect(lastAdd).toMatchObject({ ok: true, added: 3 });
    expect(screen.getByTestId('count')).toHaveTextContent('3');
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('0');
    expect(screen.getByTestId('subtotal')).toHaveTextContent('3600');
    expect(screen.getByTestId('fee')).toHaveTextContent('0');
  });

  it('keeps the ticket order cap independent of product quantities', () => {
    renderCart();
    fireEvent.click(screen.getByText('add-product'));
    fireEvent.click(screen.getByText('add-two'));
    fireEvent.click(screen.getByText('add-nine'));
    fireEvent.click(screen.getByText('add-second-tier'));

    expect(lastAdd).toMatchObject({ ok: true, added: 10 });
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('20');
    expect(screen.getByTestId('count')).toHaveTextContent('23');
  });

  it('clamps manual quantity changes to stock and the per-tier limit', () => {
    renderCart();
    fireEvent.click(screen.getByText('add-two'));
    fireEvent.click(screen.getByText('set-ninety-nine'));

    expect(screen.getByTestId('count')).toHaveTextContent(String(MAX_PER_TIER));
  });

  it('removes a line and drops the booking fee', () => {
    renderCart();
    fireEvent.click(screen.getByText('add-two'));
    fireEvent.click(screen.getByText('remove'));

    expect(screen.getByTestId('count')).toHaveTextContent('0');
    expect(screen.getByTestId('fee')).toHaveTextContent('0');
  });

  it('clears the whole cart', () => {
    renderCart();
    fireEvent.click(screen.getByText('add-two'));
    fireEvent.click(screen.getByText('clear'));

    expect(screen.getByTestId('count')).toHaveTextContent('0');
    expect(screen.getByTestId('lines')).toHaveTextContent('');
  });

  it('reduces quantities when fresh stock is lower', () => {
    renderCart();
    fireEvent.click(screen.getByText('add-nine'));
    expect(screen.getByTestId('count')).toHaveTextContent('9');

    fireEvent.click(screen.getByText('sync'));

    expect(screen.getByTestId('count')).toHaveTextContent('5');
    expect(screen.getByTestId('lines')).toHaveTextContent('tier-1:5');
  });
});
