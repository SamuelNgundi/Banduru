import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LogOut, RefreshCw, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { ComicButton } from '@/components/comic/ComicButton';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { ApiError, fetchAccountOrders, fetchCurrentAccount, logoutCustomer, requestOrderRefund } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';

function refundLabel(status: string) {
  if (status === 'pending') return 'Under review';
  if (status === 'approved') return 'Approved · awaiting manual processing';
  if (status === 'rejected') return 'Request declined';
  return 'Manually marked complete';
}

export default function AccountPage() {
  const navigate = useNavigate();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [submittingOrder, setSubmittingOrder] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const { status, data, error, cause, reload } = useAsync(async () => {
    const [account, orders] = await Promise.all([fetchCurrentAccount(), fetchAccountOrders()]);
    return { account: account.account, orders: orders.orders };
  }, []);

  async function submitRefund(event: FormEvent<HTMLFormElement>, orderNumber: string) {
    event.preventDefault();
    setSubmittingOrder(orderNumber);
    try {
      await requestOrderRefund(orderNumber, reasons[orderNumber] ?? '');
      toast.success('Refund request submitted', {
        description: 'The organizer will review your request. No money is transferred automatically.',
      });
      setReasons((current) => ({ ...current, [orderNumber]: '' }));
      reload();
    } catch (requestError) {
      toast.error(requestError instanceof ApiError ? requestError.message : 'Could not submit the refund request.');
    } finally {
      setSubmittingOrder(null);
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await logoutCustomer();
      navigate('/login', { replace: true });
    } catch (logoutError) {
      toast.error(logoutError instanceof ApiError ? logoutError.message : 'Could not sign out.');
      setSigningOut(false);
    }
  }

  if (status === 'loading') {
    return <div className="mx-auto max-w-5xl px-4 py-10 md:px-6"><LoadingPanel label="Loading your account" rows={3} /></div>;
  }
  if (status === 'error') {
    if (cause instanceof ApiError && cause.status === 401) {
      return <Navigate to="/login?returnTo=%2Faccount" replace />;
    }
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 md:px-6">
        <ErrorPanel title="Could not load your account" message={error} onRetry={reload} />
      </div>
    );
  }
  if (!data) return null;

  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 md:px-6 md:py-12">
      <SectionHeading
        eyebrow="Your Banduru"
        title="My account"
        description={`Signed in as ${data.account.email}. Your verified account keeps your orders and refund requests together.`}
        action={
          <ComicButton type="button" tone="paper" onClick={signOut} disabled={signingOut}>
            <LogOut className="h-4 w-4" aria-hidden />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </ComicButton>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-ink bg-secondary px-4 py-3 text-sm">
        <p>Refund requests are reviewed by the organizer. This app has no live payment integration, so any approved refund must be processed outside the site.</p>
        <ComicButton type="button" tone="paper" size="sm" onClick={reload}>
          <RefreshCw className="h-4 w-4" aria-hidden />
          Refresh orders
        </ComicButton>
      </div>

      {data.orders.length === 0 ? (
        <EmptyPanel
          title="No account orders yet"
          message="Orders placed with this verified email will show here."
          action={<ComicButton asChild tone="primary"><Link to="/">Browse conventions</Link></ComicButton>}
        />
      ) : (
        <section className="space-y-4" aria-label="Your orders">
          {data.orders.map((order) => (
            <article key={order.orderNumber} className="glass-panel-sm p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-ink/20 pb-3">
                <div>
                  <Link to={`/order/${encodeURIComponent(order.orderNumber)}`} className="font-display text-lg underline-offset-4 hover:underline">
                    {order.orderNumber}
                  </Link>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(order.createdAt, localZone)} · {order.ticketCount} {order.ticketCount === 1 ? 'ticket' : 'tickets'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <StickerBadge
                    tone={order.status === 'paid' ? 'green' : order.status === 'unverified' ? 'yellow' : 'red'}
                    flat
                  >
                    {order.status === 'unverified' ? 'payment unverified' : order.status}
                  </StickerBadge>
                  {order.refundRequest ? (
                    <StickerBadge
                      tone={order.refundRequest.status === 'rejected'
                        ? 'red'
                        : order.refundRequest.status === 'completed'
                          ? 'green'
                          : 'yellow'}
                      flat
                    >
                      Refund: {order.refundRequest.status}
                    </StickerBadge>
                  ) : null}
                </div>
              </div>

              <div className="mt-4 grid gap-5 md:grid-cols-[1fr_auto]">
                <div>
                  <ul className="space-y-2 text-sm">
                    {order.items.map((item, index) => (
                      <li key={`${order.orderNumber}-${item.eventTitle}-${index}`} className="flex items-start gap-2">
                        <Ticket className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                        <span>{item.eventTitle} · {item.tierName} ×{item.quantity}</span>
                      </li>
                    ))}
                  </ul>
                  {order.refundRequest ? (
                    <div className="mt-4 border-l-4 border-accent bg-secondary/70 px-3 py-2 text-sm">
                      <p className="font-display text-xs uppercase">{refundLabel(order.refundRequest.status)}</p>
                      <p className="mt-1 text-muted-foreground">Your reason: {order.refundRequest.reason}</p>
                      {order.refundRequest.adminNote ? (
                        <p className="mt-1">Organizer note: {order.refundRequest.adminNote}</p>
                      ) : null}
                    </div>
                  ) : order.status === 'paid' ? (
                    <form onSubmit={(event) => submitRefund(event, order.orderNumber)} className="mt-4 max-w-xl space-y-2">
                      <label htmlFor={`refund-${order.orderNumber}`} className="font-display text-xs uppercase">
                        Request refund review
                      </label>
                      <Textarea
                        id={`refund-${order.orderNumber}`}
                        value={reasons[order.orderNumber] ?? ''}
                        onChange={(event) => setReasons((current) => ({
                          ...current,
                          [order.orderNumber]: event.target.value,
                        }))}
                        placeholder="Tell us why you are requesting a refund (at least 10 characters)."
                        minLength={10}
                        maxLength={1000}
                        required
                        className="min-h-24 border-2 border-ink bg-card"
                        disabled={submittingOrder === order.orderNumber}
                      />
                      <ComicButton type="submit" tone="paper" size="sm" disabled={submittingOrder === order.orderNumber}>
                        {submittingOrder === order.orderNumber ? 'Submitting…' : 'Submit refund request'}
                      </ComicButton>
                    </form>
                  ) : null}
                </div>

                <dl className="min-w-40 space-y-1 text-sm md:text-right">
                  <div className="flex justify-between gap-4 md:justify-end">
                    <dt className="text-muted-foreground">Subtotal</dt>
                    <dd>{formatMoney(order.subtotalCents)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 md:justify-end">
                    <dt className="text-muted-foreground">Fee</dt>
                    <dd>{formatMoney(order.feeCents)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-t-2 border-ink pt-1 font-display md:justify-end">
                    <dt>Total</dt>
                    <dd>{formatMoney(order.totalCents)}</dd>
                  </div>
                </dl>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
