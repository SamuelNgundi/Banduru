import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { ComicButton } from '@/components/comic/ComicButton';
import { useCart } from '@/contexts/CartContext';
import { formatMoney } from '@/lib/format';

export default function CheckoutPage() {
  const { lines, count, totalCents } = useCart();

  if (lines.length === 0) return <Navigate to="/cart" replace />;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 md:px-6 md:py-16">
      <Link to="/cart" className="inline-flex items-center gap-2 text-sm underline-offset-4 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to cart
      </Link>

      <section className="glass-panel mt-6 p-6 md:p-8" aria-labelledby="checkout-unavailable">
        <ShieldCheck className="h-8 w-8 text-accent" aria-hidden />
        <h1 id="checkout-unavailable" className="mt-4 text-3xl text-balance">
          Checkout is unavailable
        </h1>
        <p className="mt-3 max-w-prose text-pretty text-muted-foreground">
          Secure online payment processing has not been configured. No payment will be taken and
          nothing will be purchased or fulfilled. Your cart is unchanged.
        </p>
        <p className="mt-4 font-display text-lg">
          {count} {count === 1 ? 'item' : 'items'} · {formatMoney(totalCents)}
        </p>
        <ComicButton asChild tone="primary" size="lg" className="mt-6">
          <Link to="/cart">Review your cart</Link>
        </ComicButton>
      </section>
    </div>
  );
}
