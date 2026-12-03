import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';
import { MAX_PER_TIER } from '@/lib/constants';
import { formatMoney } from '@/lib/format';
import { cartLineKey, cartLineName, remaining } from '@/lib/inventory';
import { ComicButton } from '@/components/comic/ComicButton';
import { QuantityStepper } from '@/components/comic/QuantityStepper';
import { EmptyPanel } from '@/components/comic/StatePanels';

export default function CartPage() {
  const { lines, count, subtotalCents, feeCents, totalCents, setQuantity, removeLine } =
    useCart();

  if (lines.length === 0) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-12 md:px-6 md:py-20">
        <EmptyPanel
          title="Your cart is empty"
          message="Nothing in here yet. Browse conventions or visit the shop to add tickets, comics, merch, and accessories."
          action={
            <div className="flex flex-wrap gap-3">
              <ComicButton asChild tone="primary" size="lg">
                <Link to="/">Browse conventions</Link>
              </ComicButton>
              <ComicButton asChild tone="paper" size="lg">
                <Link to="/shop">Visit the shop</Link>
              </ComicButton>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <div className="enter flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="mt-2 text-3xl text-balance md:text-4xl">Your cart</h1>
        </div>
        <Link to="/" className="text-sm underline-offset-4 hover:underline">
          ← Keep browsing
        </Link>
      </div>

      <div className="mt-8 grid gap-8 md:grid-cols-[1.5fr_1fr] md:items-start">
        <section aria-labelledby="cart-heading" className="min-w-0">
          <h2 id="cart-heading" className="text-xl text-balance">
            Items ({count})
          </h2>
          <ul className="mt-4 space-y-4">
            {lines.map((line) => (
              <li
                key={cartLineKey(line)}
                className="glass-panel-sm lift flex flex-col gap-3 p-4 md:flex-row md:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    {line.kind === 'ticket' ? line.eventTitle : line.category}
                  </p>
                  <p className="font-display text-base leading-tight">
                    {line.kind === 'ticket' ? (
                      <Link className="hover:underline" to={`/events/${encodeURIComponent(line.eventSlug)}`}>
                        {cartLineName(line)}
                      </Link>
                    ) : (
                      <Link className="hover:underline" to={`/products/${encodeURIComponent(line.productSlug)}`}>
                        {cartLineName(line)}
                      </Link>
                    )}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatMoney(line.unitPriceCents)} each · {remaining(line)} available
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <QuantityStepper
                    value={line.quantity}
                    max={Math.min(remaining(line), MAX_PER_TIER)}
                    min={1}
                    onChange={(value) => setQuantity(cartLineKey(line), value)}
                    label={cartLineName(line)}
                  />
                  <button
                    type="button"
                    onClick={() => removeLine(cartLineKey(line))}
                    aria-label={`Remove ${cartLineName(line)}`}
                    className="flex h-11 w-11 items-center justify-center border-[3px] border-ink bg-card transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <p className="w-full text-right font-display text-lg md:w-24">
                  {formatMoney(line.unitPriceCents * line.quantity)}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <ComicButton asChild tone="paper">
              <Link to="/shop">Continue shopping</Link>
            </ComicButton>
            <ComicButton asChild tone="paper" size="lg">
              <Link to="/shop">Browse the shop</Link>
            </ComicButton>
          </div>
        </section>

        <aside className="md:sticky md:top-24">
          <div className="glass-panel enter p-5">
            <p className="font-comic text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Order summary
            </p>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  Subtotal ({count} {count === 1 ? 'item' : 'items'})
                </span>
                <span className="shrink-0 font-medium">{formatMoney(subtotalCents)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Booking fee</span>
                <span className="shrink-0 font-medium">{formatMoney(feeCents)}</span>
              </div>
              <div className="flex justify-between gap-3 border-t-2 border-ink pt-3 font-display text-xl">
                <span>Total</span>
                <span>{formatMoney(totalCents)}</span>
              </div>
            </div>

            <p className="mt-5 text-xs text-pretty text-muted-foreground">
              Checkout is currently unavailable while secure payment processing is being configured.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
