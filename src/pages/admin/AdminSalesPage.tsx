import { Link } from 'react-router-dom';
import { adminListEvents } from '@/lib/api';
import { useAsync } from '@/hooks/use-async';
import { formatDateRange, formatMoney } from '@/lib/format';
import { remaining } from '@/lib/inventory';
import { ComicButton } from '@/components/comic/ComicButton';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="glass-panel-sm p-4">
      <p className="font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl leading-none md:text-3xl">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export default function AdminSalesPage() {
  const { status, data, error, reload } = useAsync(adminListEvents, []);
  const events = data ?? [];

  const totals = events.reduce(
    (acc, event) => ({
      capacity: acc.capacity + event.capacity,
      sold: acc.sold + event.sold,
      gross: acc.gross + event.grossCents,
    }),
    { capacity: 0, sold: 0, gross: 0 },
  );
  const sellThrough = totals.capacity > 0 ? Math.round((totals.sold / totals.capacity) * 100) : 0;

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Numbers"
        title="Sales overview"
        description="Allocated, sold and remaining inventory per tier, with gross sales before fees."
        action={
          <ComicButton asChild tone="paper" size="sm">
            <Link to="/admin">Manage events</Link>
          </ComicButton>
        }
      />

      {status === 'loading' ? <LoadingPanel label="Counting tickets" rows={4} /> : null}

      {status === 'error' ? (
        <ErrorPanel
          title="Could not load sales"
          message={error ?? 'The organizer API did not respond.'}
          onRetry={reload}
        />
      ) : null}

      {status === 'success' && events.length === 0 ? (
        <EmptyPanel
          title="Nothing to count yet"
          message="Publish an event with at least one tier and sales will show up here."
          action={
            <ComicButton asChild tone="primary">
              <Link to="/admin/events/new">Create an event</Link>
            </ComicButton>
          }
        />
      ) : null}

      {status === 'success' && events.length > 0 ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <StatCard label="Allocated" value={String(totals.capacity)} hint="Seats across all tiers" />
            <StatCard label="Sold" value={String(totals.sold)} hint={`${sellThrough}% sell-through`} />
            <StatCard label="Remaining" value={String(totals.capacity - totals.sold)} hint="Still on sale" />
            <StatCard label="Gross sales" value={formatMoney(totals.gross)} hint="Before booking fees" />
          </div>

          <div className="space-y-6">
            {events.map((event) => {
              const eventLeft = event.capacity - event.sold;
              const eventPct = event.capacity > 0 ? Math.round((event.sold / event.capacity) * 100) : 0;

              return (
                <section key={event.id} className="glass-panel">
                  <div className="flex flex-col gap-3 border-b-[3px] border-ink p-4 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg text-balance">{event.title}</h2>
                        <StickerBadge tone={event.status === 'published' ? 'green' : 'ink'} flat>
                          {event.status}
                        </StickerBadge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDateRange(event.startsAt, event.endsAt, event.timezone)} · {event.venue},{' '}
                        {event.city}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-sm">
                      <span>
                        <span className="text-muted-foreground">Sold </span>
                        <span className="font-display">{event.sold}</span>
                        <span className="text-muted-foreground"> / {event.capacity}</span>
                      </span>
                      <span>
                        <span className="text-muted-foreground">Left </span>
                        <span className="font-display">{eventLeft}</span>
                      </span>
                      <span>
                        <span className="text-muted-foreground">Gross </span>
                        <span className="font-display">{formatMoney(event.grossCents)}</span>
                      </span>
                    </div>
                  </div>

                  <div className="px-4 pt-3">
                    <div className="h-3 w-full border-2 border-ink bg-secondary" aria-hidden>
                      <div className="h-full bg-primary" style={{ width: `${Math.min(eventPct, 100)}%` }} />
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{eventPct}% sold</p>
                  </div>

                  <div className="w-full max-w-full overflow-x-auto p-4">
                    <table className="w-full min-w-[680px] border-collapse text-sm">
                      <thead>
                        <tr className="border-b-[3px] border-ink text-left">
                          <th className="whitespace-nowrap px-2 py-2 font-comic text-[10px] uppercase tracking-[0.14em]">
                            Tier
                          </th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                            Price
                          </th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                            Allocated
                          </th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                            Sold
                          </th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                            Remaining
                          </th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                            Gross
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {event.tiers.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-2 py-4 text-sm text-muted-foreground">
                              No tiers configured.
                            </td>
                          </tr>
                        ) : (
                          event.tiers.map((tier) => (
                            <tr key={tier.id} className="border-b-2 border-ink/15">
                              <td className="whitespace-nowrap px-2 py-3">
                                <span className="font-medium">{tier.name}</span>
                                {tier.kind === 'addon' ? (
                                  <span className="ml-2 border border-ink px-1 text-[10px] uppercase">
                                    Add-on
                                  </span>
                                ) : null}
                              </td>
                              <td className="whitespace-nowrap px-2 py-3 text-right">
                                {formatMoney(tier.priceCents)}
                              </td>
                              <td className="whitespace-nowrap px-2 py-3 text-right">{tier.capacity}</td>
                              <td className="whitespace-nowrap px-2 py-3 text-right">{tier.sold}</td>
                              <td className="whitespace-nowrap px-2 py-3 text-right">
                                <span className={remaining(tier) === 0 ? 'font-semibold text-primary' : ''}>
                                  {remaining(tier)}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-2 py-3 text-right">
                                {formatMoney(tier.priceCents * tier.sold)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-[3px] border-ink">
                          <td className="whitespace-nowrap px-2 py-3 font-display text-xs uppercase tracking-[0.1em]">
                            Event total
                          </td>
                          <td className="px-2 py-3" />
                          <td className="whitespace-nowrap px-2 py-3 text-right font-display">
                            {event.capacity}
                          </td>
                          <td className="whitespace-nowrap px-2 py-3 text-right font-display">
                            {event.sold}
                          </td>
                          <td className="whitespace-nowrap px-2 py-3 text-right font-display">{eventLeft}</td>
                          <td className="whitespace-nowrap px-2 py-3 text-right font-display">
                            {formatMoney(event.grossCents)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </section>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
