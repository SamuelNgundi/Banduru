import { Mail, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ComicButton } from '@/components/comic/ComicButton';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { EmailTicketsDialog } from '@/components/tickets/EmailTicketsDialog';
import { TicketCard } from '@/components/tickets/TicketCard';
import { useAsync } from '@/hooks/use-async';
import { ApiError, fetchOrder } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';

export default function OrderConfirmationPage() {
  const { orderNumber = '' } = useParams<{ orderNumber: string }>();
  const [emailOpen, setEmailOpen] = useState(false);
  const { status, data: order, error, cause, reload } = useAsync(
    () => fetchOrder(orderNumber),
    [orderNumber],
  );

  if (status === 'loading') {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-10 md:px-6">
        <LoadingPanel label="Stamping your tickets" rows={4} />
      </div>
    );
  }

  if (status === 'error') {
    if (cause instanceof ApiError && cause.status === 401) {
      const returnTo = `/order/${encodeURIComponent(orderNumber)}`;
      return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
    }
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-10 md:px-6">
        <ErrorPanel
          title="We could not find that order"
          message={error ?? 'Something went wrong while loading the order.'}
          onRetry={reload}
        />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-12 md:px-6">
        <EmptyPanel
          title="Order not found"
          message="That order number does not match anything in our records. Check the link in your confirmation email."
          action={
            <ComicButton asChild tone="primary">
              <Link to="/">Back to conventions</Link>
            </ComicButton>
          }
        />
      </div>
    );
  }

  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const paymentConfirmed = order.status === 'paid';
  const statusHeading = paymentConfirmed
    ? 'ORDER SUCCESSFUL!'
    : order.status === 'refunded'
      ? 'ORDER REFUNDED'
      : 'PAYMENT NOT CONFIRMED';

  return (    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6 md:py-12">
      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="text-sm underline-offset-4 hover:underline">
          ← Back to conventions
        </Link>
        {paymentConfirmed ? (
          <div className="flex flex-wrap gap-2">
            <ComicButton tone="accent" onClick={() => setEmailOpen(true)}>
              <Mail className="h-4 w-4" aria-hidden />
              Email tickets
            </ComicButton>
            <ComicButton tone="paper" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden />
              Print tickets
            </ComicButton>
          </div>
        ) : null}
      </div>

      <header className="glass-ink enter group relative mt-5 overflow-hidden p-6 md:p-10">
        <div aria-hidden className="pointer-events-none absolute inset-0 speed-lines opacity-20" />
        <span aria-hidden className="card-sheen" />
        <div className="relative">
          <p className="font-comic text-xs uppercase tracking-[0.16em] text-accent">
            {paymentConfirmed ? 'Order successful' : order.status === 'refunded' ? 'Refunded' : 'Unverified'}
          </p>
          <h1 className="mt-4 text-4xl leading-[0.95] text-balance md:text-6xl">
            {statusHeading}
          </h1>
          <p className="mt-3 max-w-prose text-sm text-pretty text-paper/80 md:text-base">
            {paymentConfirmed
              ? `Your payment was confirmed. ${order.tickets.length} ${
                  order.tickets.length === 1 ? 'ticket has' : 'tickets have'
                } been issued to ${order.buyerName}.`
              : order.status === 'refunded'
                ? 'This order is recorded as refunded. Its ticket codes are no longer available.'
                : 'This legacy order has no verified payment. No ticket codes are available, and this record is not proof of payment.'}
          </p>

          <dl className="mt-6 grid gap-3 md:grid-cols-3">
            <div className="border-2 border-paper/30 p-3">
              <dt className="font-comic text-[10px] uppercase tracking-[0.16em] text-paper/60">
                Order number
              </dt>
              <dd className="mt-1 font-display text-base tracking-[0.08em]">{order.orderNumber}</dd>
            </div>
            <div className="border-2 border-paper/30 p-3">
              <dt className="font-comic text-[10px] uppercase tracking-[0.16em] text-paper/60">
                Placed
              </dt>
              <dd className="mt-1 text-sm">{formatDateTime(order.createdAt, localZone)}</dd>
            </div>
            <div className="border-2 border-paper/30 p-3">
              <dt className="font-comic text-[10px] uppercase tracking-[0.16em] text-paper/60">
                {paymentConfirmed ? 'Paid' : 'Order total'}
              </dt>
              <dd className="mt-1 font-display text-base">{formatMoney(order.totalCents)}</dd>
            </div>
          </dl>
        </div>
      </header>

      <section className="mt-8" aria-labelledby="tickets-heading">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="tickets-heading" className="text-2xl text-balance">
            {paymentConfirmed ? 'Your tickets' : 'Ticket status'}
          </h2>
          {paymentConfirmed ? (
            <p className="text-xs text-muted-foreground">One code per seat · non-transferable</p>
          ) : null}
        </div>

        {paymentConfirmed ? (
          <div className="enter mt-4 grid gap-5 md:grid-cols-2" style={{ animationDelay: '120ms' }}>
            {order.tickets.map((ticket) => (
              <TicketCard key={ticket.code} ticket={ticket} orderNumber={order.orderNumber} />
            ))}
          </div>
        ) : (
          <p className="mt-4 border-2 border-ink bg-secondary px-4 py-3 text-sm text-pretty">
            Ticket codes and entry actions are unavailable because payment was not verified.
          </p>
        )}
      </section>

      <section className="mt-8 grid gap-6 md:grid-cols-2" aria-labelledby="details-heading">
        <div className="glass-panel p-5">
          <h2 id="details-heading" className="text-lg text-balance">
            Order details
          </h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="text-right font-medium">{order.buyerName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="break-words text-right font-medium">{order.buyerEmail}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Order</dt>
              <dd className="text-right font-mono text-xs">{order.orderNumber}</dd>
            </div>
          </dl>

          <ul className="mt-4 space-y-2 border-t-2 border-dashed border-ink/40 pt-4 text-sm">
            {order.items.map((item) => (
              <li key={`${item.eventSlug}-${item.tierName}`} className="flex justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-medium">{item.tierName}</span>
                  <span className="block text-xs text-muted-foreground">
                    {item.eventTitle} · ×{item.quantity}
                  </span>
                </span>
                <span className="shrink-0 font-medium">
                  {formatMoney(item.unitPriceCents * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass-panel p-5">
          <h2 className="text-lg text-balance">Payment</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="font-medium">{formatMoney(order.subtotalCents)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Booking fee</dt>
              <dd className="font-medium">{formatMoney(order.feeCents)}</dd>
            </div>
            <div className="flex justify-between border-t-2 border-ink pt-3 font-display text-xl">
              <dt>{paymentConfirmed ? 'Total paid' : 'Order total'}</dt>
              <dd>{formatMoney(order.totalCents)}</dd>
            </div>
            <div className="flex justify-between pt-2">
              <dt className="text-muted-foreground">Payment</dt>
              <dd className="font-medium">
                {order.paymentMethod === 'mpesa_mock'
                  ? `M-Pesa (legacy simulated) · ${order.paymentPhone ?? 'phone unavailable'}`
                  : `Card (legacy simulated) · •••• ${order.cardLast4 ?? '----'}`}
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-pretty text-muted-foreground">
            This payment record predates live payment processing. It has no confirmed provider
            transaction and must not be treated as proof of payment.
          </p>
          <ComicButton asChild tone="paper" className="mt-4 w-full print-hide">
            <Link to="/">Find another convention</Link>
          </ComicButton>
        </div>
      </section>

      {paymentConfirmed ? (
        <EmailTicketsDialog
          open={emailOpen}
          onOpenChange={setEmailOpen}
          orderNumber={order.orderNumber}
        />
      ) : null}
    </div>
  );
}
