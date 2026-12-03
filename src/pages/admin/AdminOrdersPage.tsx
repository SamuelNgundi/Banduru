import { useState } from 'react';
import { PackageCheck, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ComicButton } from '@/components/comic/ComicButton';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { useAsync } from '@/hooks/use-async';
import { adminListOrders, adminUpdateRefundRequest, type RefundRequestStatus, ApiError } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { comicSelectTriggerClass } from '@/components/comic/field-styles';
import { Input } from '@/components/ui/input';

export default function AdminOrdersPage() {
  const { status, data, error, reload } = useAsync(adminListOrders, []);
  const [refundStatuses, setRefundStatuses] = useState<Record<string, Exclude<RefundRequestStatus, 'pending'>>>({});
  const [refundNotes, setRefundNotes] = useState<Record<string, string>>({});
  const [savingRefund, setSavingRefund] = useState<string | null>(null);
  const orders = data?.orders ?? [];

  async function updateRefund(id: string) {
    const nextStatus = refundStatuses[id];
    if (!nextStatus) {
      toast.error('Choose an outcome for the refund request.');
      return;
    }
    setSavingRefund(id);
    try {
      await adminUpdateRefundRequest(id, nextStatus, refundNotes[id] ?? '');
      toast.success('Refund request updated.');
      reload();
    } catch (updateError) {
      toast.error(updateError instanceof ApiError ? updateError.message : 'Could not update the refund request.');
    } finally {
      setSavingRefund(null);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Transactions"
        title="Orders"
        description="The 100 most recent orders, including refunded orders."
        action={
          <ComicButton type="button" tone="paper" size="sm" onClick={reload}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            Refresh
          </ComicButton>
        }
      />

      {status === 'loading' ? <LoadingPanel label="Loading recent orders" rows={4} /> : null}
      {status === 'error' ? (
        <ErrorPanel
          title="Could not load orders"
          message={error ?? 'The organizer API did not respond.'}
          onRetry={reload}
        />
      ) : null}
      {status === 'success' && orders.length === 0 ? (
        <EmptyPanel
          title="No orders yet"
          message="Orders with a verified payment will appear here."
          action={
            <ComicButton asChild tone="paper">
              <Link to="/admin">Manage events</Link>
            </ComicButton>
          }
        />
      ) : null}

      {status === 'success' && orders.length > 0 ? (
        <>
          <p className="text-xs text-muted-foreground">
            Showing {orders.length} recent {orders.length === 1 ? 'order' : 'orders'}.
          </p>
          <div className="glass-panel w-full max-w-full overflow-x-auto">
            <table className="w-full min-w-[1180px] border-collapse text-sm">
              <thead>
                <tr className="border-b-[3px] border-ink text-left">
                  <th className="whitespace-nowrap px-3 py-3 font-comic text-[10px] uppercase tracking-[0.14em]">
                    Order
                  </th>
                  <th className="whitespace-nowrap px-3 py-3 font-comic text-[10px] uppercase tracking-[0.14em]">
                    Customer
                  </th>
                  <th className="whitespace-nowrap px-3 py-3 font-comic text-[10px] uppercase tracking-[0.14em]">
                    Tickets / items
                  </th>
                  <th className="whitespace-nowrap px-3 py-3 font-comic text-[10px] uppercase tracking-[0.14em]">
                    Payment
                  </th>
                  <th className="whitespace-nowrap px-3 py-3 font-comic text-[10px] uppercase tracking-[0.14em]">
                    Status
                  </th>
                  <th className="whitespace-nowrap px-3 py-3 font-comic text-[10px] uppercase tracking-[0.14em]">
                    Refund request
                  </th>
                  <th className="whitespace-nowrap px-3 py-3 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.orderNumber} className="border-b-2 border-ink/15 align-top">
                    <td className="whitespace-nowrap px-3 py-3">
                      <Link
                        to={`/order/${encodeURIComponent(order.orderNumber)}`}
                        className="font-mono text-xs underline-offset-4 hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                      <span className="mt-1 block text-[11px] text-muted-foreground">
                        {formatDateTime(order.createdAt, Intl.DateTimeFormat().resolvedOptions().timeZone)}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="block font-medium">{order.buyerName}</span>
                      <span className="break-all text-xs text-muted-foreground">{order.buyerEmail}</span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="mb-1 flex items-center gap-1 font-display text-sm">
                        <PackageCheck className="h-3.5 w-3.5" aria-hidden />
                        {order.ticketCount} {order.ticketCount === 1 ? 'ticket' : 'tickets'}
                      </span>
                      <ul className="space-y-1 text-xs text-muted-foreground">
                        {order.items.map((item, index) => (
                          <li key={`${item.eventTitle}-${item.tierName}-${index}`}>
                            {item.eventTitle} · {item.tierName} ×{item.quantity}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {order.paymentMethod === 'mpesa_mock'
                        ? 'M-Pesa (legacy simulated)'
                        : 'Card (legacy simulated)'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <StickerBadge
                        tone={order.status === 'paid' ? 'green' : order.status === 'unverified' ? 'yellow' : 'red'}
                        flat
                      >
                        {order.status === 'unverified' ? 'payment unverified' : order.status}
                      </StickerBadge>
                    </td>
                    <td className="max-w-sm px-3 py-3">
                      {order.refundRequest ? (
                        <div className="space-y-2">
                          <StickerBadge
                            tone={order.refundRequest.status === 'rejected'
                              ? 'red'
                              : order.refundRequest.status === 'completed'
                                ? 'green'
                                : 'yellow'}
                            flat
                          >
                            {order.refundRequest.status}
                          </StickerBadge>
                          <p className="whitespace-normal text-xs">{order.refundRequest.reason}</p>
                          {order.refundRequest.adminNote ? (
                            <p className="whitespace-normal text-xs text-muted-foreground">
                              Last admin note: {order.refundRequest.adminNote}
                            </p>
                          ) : null}
                          {order.refundRequest.status === 'pending' || order.refundRequest.status === 'approved' ? (
                            <>
                              <select
                                aria-label={`Next refund status for ${order.orderNumber}`}
                                value={refundStatuses[order.refundRequest.id] ?? ''}
                                onChange={(event) => setRefundStatuses((current) => ({
                                  ...current,
                                  [order.refundRequest!.id]: event.target.value as Exclude<RefundRequestStatus, 'pending'>,
                                }))}
                                className={comicSelectTriggerClass}
                              >
                                <option value="" disabled>Choose decision</option>
                                {order.refundRequest.status === 'pending' ? (
                                  <>
                                    <option value="approved">Approve request</option>
                                    <option value="rejected">Reject request</option>
                                  </>
                                ) : (
                                  <>
                                    <option value="completed">Mark manually refunded</option>
                                    <option value="rejected">Reject request</option>
                                  </>
                                )}
                              </select>
                              <Input
                                aria-label={`Admin note for ${order.orderNumber}`}
                                value={refundNotes[order.refundRequest.id] ?? ''}
                                onChange={(event) => setRefundNotes((current) => ({
                                  ...current,
                                  [order.refundRequest!.id]: event.target.value,
                                }))}
                                placeholder="Optional customer-facing note"
                                maxLength={1000}
                                className="h-9 border-2 border-ink bg-card text-xs"
                              />
                              <ComicButton
                                type="button"
                                tone="paper"
                                size="sm"
                                onClick={() => updateRefund(order.refundRequest!.id)}
                                disabled={savingRefund === order.refundRequest.id}
                              >
                                {savingRefund === order.refundRequest.id ? 'Saving…' : 'Save decision'}
                              </ComicButton>
                              <p className="text-[11px] text-muted-foreground">
                                Marking complete only records a manual action; no money is transferred here.
                              </p>
                            </>
                          ) : null}
                        </div>
                      ) : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-display">
                      {formatMoney(order.totalCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}
