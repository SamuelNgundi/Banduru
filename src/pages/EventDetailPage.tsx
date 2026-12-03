import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarDays, ChevronRight, Clock, MapPin, Plus, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { fetchEventBySlug } from '@/lib/api';
import { useAsync } from '@/hooks/use-async';
import { useCart } from '@/contexts/CartContext';
import { formatDateLong, formatDateRange, formatMoney, formatTime } from '@/lib/format';
import { maxPurchasable, remaining } from '@/lib/inventory';
import { ComicButton } from '@/components/comic/ComicButton';
import { QuantityStepper } from '@/components/comic/QuantityStepper';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { TicketStub } from '@/components/comic/TicketStub';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { Reveal } from '@/components/comic/Reveal';
import { StockBadge } from '@/components/events/StockBadge';
import type { TicketTier } from '@/types';

const HIGHLIGHTS = [
  { title: 'Artist alley', body: '120 tables of prints, zines and commissions.' },
  { title: 'Cosplay runway', body: 'Open-entry contest with live judging both days.' },
  { title: 'Panel rooms', body: 'Hourly panels on craft, fandom and publishing.' },
  { title: 'After dark', body: 'Late screenings, arcade floor and ramen alley.' },
];

export default function EventDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { status, data: event, error, reload } = useAsync(() => fetchEventBySlug(slug), [slug]);
  const { lines, count, ticketCount, subtotalCents, feeCents, totalCents, addLine } = useCart();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [selectedImage, setSelectedImage] = useState<{ eventId: string; index: number } | null>(null);

  const inCartByTier = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of lines) {
      if (line.kind === 'ticket') map.set(line.tierId, line.quantity);
    }
    return map;
  }, [lines]);

  function handleAdd(tier: TicketTier) {
    if (!event) return;
    const quantity = quantities[tier.id] ?? 0;
    if (quantity <= 0) return;

    const result = addLine(
      {
        kind: 'ticket',
        tierId: tier.id,
        eventId: event.id,
        eventSlug: event.slug,
        eventTitle: event.title,
        tierName: tier.name,
        unitPriceCents: tier.priceCents,
        capacity: tier.capacity,
        sold: tier.sold,
      },
      quantity,
    );

    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(`${result.added} × ${tier.name} added to your cart.`);
    setQuantities((current) => ({ ...current, [tier.id]: 0 }));
  }

  if (status === 'loading') {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10 md:px-6">
        <LoadingPanel label="Pulling the poster" rows={5} />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10 md:px-6">
        <ErrorPanel
          title="That convention did not load"
          message={error ?? 'Something went wrong.'}
          onRetry={reload}
        />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10 md:px-6">
        <EmptyPanel
          title="No such convention"
          message="That link does not match any convention on the board. It may have been unpublished."
          action={
            <ComicButton asChild tone="primary">
              <Link to="/">Back to the board</Link>
            </ComicButton>
          }
        />
      </div>
    );
  }

  const allSoldOut = event.tiers.length > 0 && event.tiers.every((tier) => remaining(tier) === 0);
  const eventImageUrls = event.imageUrls?.length
    ? event.imageUrls
    : event.heroImageUrl
      ? [event.heroImageUrl]
      : [];
  const selectedImageIndex = selectedImage?.eventId === event.id ? selectedImage.index : 0;
  const selectedImageUrl = eventImageUrls[selectedImageIndex] ?? event.heroImageUrl;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 md:px-6 md:py-10 md:pb-10">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-muted-foreground">
        <Link to="/" className="underline-offset-4 hover:text-foreground hover:underline">
          Conventions
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden />
        <span className="truncate text-foreground">{event.title}</span>
      </nav>

      <div className="mt-5 grid gap-8 md:grid-cols-[1.6fr_1fr] md:items-start">
        <div className="min-w-0">
          <div className="group overflow-hidden bg-card ink-panel">
            <div className="relative aspect-[16/10] md:aspect-[16/7]">
              {selectedImageUrl ? (
                <img
                  src={selectedImageUrl}
                  alt={`${event.title} convention floor`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-muted">
                  <span className="font-display text-sm uppercase tracking-[0.2em] text-muted-foreground">
                    Poster coming soon
                  </span>
                </div>
              )}
              <div aria-hidden className="pointer-events-none absolute inset-0 halftone opacity-25" />
              <span aria-hidden className="card-sheen" />
              <div className="absolute left-4 top-4">
                <StickerBadge tone={allSoldOut ? 'red' : 'yellow'}>
                  {allSoldOut ? 'Sold out' : 'On sale now'}
                </StickerBadge>
              </div>
            </div>
            <div className="enter border-t-[3px] border-ink bg-ink p-5 text-paper md:p-6">
              <p className="font-comic text-xs uppercase tracking-[0.22em] text-accent">
                {formatDateRange(event.startsAt, event.endsAt, event.timezone)}
              </p>
              <h1 className="mt-2 text-3xl text-balance md:text-5xl">{event.title}</h1>
              <p className="mt-2 max-w-prose text-sm text-pretty text-paper/80 md:text-base">
                {event.tagline}
              </p>
            </div>
          </div>
          {eventImageUrls.length > 1 ? (
            <div className="mt-3 flex flex-wrap gap-3" role="group" aria-label="Convention images">
              {eventImageUrls.map((imageUrl, index) => (
                <button
                  key={`${imageUrl}-${index}`}
                  type="button"
                  aria-label={`Show convention image ${index + 1}`}
                  aria-pressed={index === selectedImageIndex}
                  onClick={() => setSelectedImage({ eventId: event.id, index })}
                  className={`h-16 w-20 overflow-hidden border-[3px] border-ink ${
                    index === selectedImageIndex ? 'ring-4 ring-ring/50' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={imageUrl} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}

          <dl className="mt-6 grid gap-3 md:grid-cols-3">
            <div className="glass-panel-sm p-3">
              <dt className="flex items-center gap-1.5 font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                Dates
              </dt>
              <dd className="mt-1 text-sm font-medium">
                {formatDateLong(event.startsAt, event.timezone)}
              </dd>
            </div>
            <div className="glass-panel-sm p-3">
              <dt className="flex items-center gap-1.5 font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                Venue
              </dt>
              <dd className="mt-1 text-sm font-medium">
                {event.venue}, {event.city}
              </dd>
            </div>
            <div className="glass-panel-sm p-3">
              <dt className="flex items-center gap-1.5 font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                <Clock className="h-3.5 w-3.5" aria-hidden />
                Doors
              </dt>
              <dd className="mt-1 text-sm font-medium">
                {formatTime(event.startsAt, event.timezone)} — late
              </dd>
            </div>
          </dl>

          <section className="mt-8" aria-labelledby="about-heading">
            <Reveal>
              <h2 id="about-heading" className="text-2xl text-balance">
                About this con
              </h2>
              <p className="mt-3 max-w-prose whitespace-pre-line text-sm text-pretty leading-relaxed text-muted-foreground md:text-base">
                {event.description}
              </p>
            </Reveal>
          </section>

          <section className="mt-8" aria-labelledby="inside-heading">
            <Reveal>
              <h2 id="inside-heading" className="text-2xl text-balance">
                What&apos;s inside
              </h2>
            </Reveal>
            <ul className="mt-4 grid gap-3 md:grid-cols-2">
              {HIGHLIGHTS.map((item, index) => (
                <Reveal
                  as="li"
                  key={item.title}
                  delay={index * 70}
                  className="glass-panel-sm p-4"
                >
                  <p className="flex items-center gap-2 font-display text-sm uppercase tracking-[0.06em]">
                    <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                    {item.title}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{item.body}</p>
                </Reveal>
              ))}
            </ul>
          </section>

          <section className="mt-10" aria-labelledby="tiers-heading">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="inline-block border-2 border-ink bg-accent px-2 py-0.5 font-comic text-xs uppercase tracking-[0.18em] text-accent-foreground">
                  Pick your pass
                </p>
                <h2 id="tiers-heading" className="mt-2 text-2xl text-balance md:text-3xl">
                  Ticket tiers
                </h2>
              </div>
              <p className="text-xs text-muted-foreground">Max 10 per tier · 20 per order</p>
            </div>

            <div className="mt-5 space-y-5">
              {event.tiers.length === 0 ? (
                <EmptyPanel
                  title="No tiers on sale yet"
                  message="The organizer has not published ticket tiers for this convention."
                />
              ) : (
                event.tiers.map((tier) => {
                  const inCart = inCartByTier.get(tier.id) ?? 0;
                  const max = maxPurchasable(tier, inCart);
                  const soldOut = remaining(tier) === 0;
                  const quantity = quantities[tier.id] ?? 0;

                  return (
                    <TicketStub
                      key={tier.id}
                      stub={
                        <>
                          <div className="text-left md:text-center">
                            <p className="font-display text-2xl leading-none">
                              {formatMoney(tier.priceCents)}
                            </p>
                            <p className="mt-1 font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                              per ticket
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <QuantityStepper
                              value={quantity}
                              max={max}
                              onChange={(value) =>
                                setQuantities((current) => ({ ...current, [tier.id]: value }))
                              }
                              label={tier.name}
                              disabled={soldOut || max === 0}
                            />
                            <ComicButton
                              size="sm"
                              tone="primary"
                              onClick={() => handleAdd(tier)}
                              disabled={soldOut || max === 0 || quantity === 0}
                            >
                              <Plus className="h-4 w-4" aria-hidden />
                              Add
                            </ComicButton>
                          </div>
                        </>
                      }
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg text-balance">{tier.name}</h3>
                            {tier.kind === 'addon' ? (
                              <StickerBadge tone="ink" flat>
                                Add-on
                              </StickerBadge>
                            ) : null}
                          </div>
                          <p className="mt-1 max-w-prose text-sm text-pretty text-muted-foreground">
                            {tier.description}
                          </p>
                        </div>
                        <StockBadge tier={tier} />
                      </div>
                      <p className="mt-3 text-xs text-muted-foreground">
                        {remaining(tier)} of {tier.capacity} remaining
                        {inCart > 0 ? ` · ${inCart} in your cart` : ''}
                      </p>
                    </TicketStub>
                  );
                })
              )}
            </div>
          </section>
        </div>

        <aside className="hidden md:sticky md:top-24 md:block">
          <div className="glass-panel enter p-5">
            <p className="font-comic text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Your cart
            </p>
            <div className="mt-2 flex items-end gap-2">
              <p className="font-display text-4xl leading-none">{count}</p>
              <p className="pb-1 text-sm text-muted-foreground">
                {count === 1 ? 'item' : 'items'}
              </p>
            </div>
            <div className="mt-4 space-y-2 border-t-2 border-dashed border-ink/40 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium">{formatMoney(subtotalCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Booking fee</span>
                <span className="font-medium">{formatMoney(feeCents)}</span>
              </div>
              <div className="flex justify-between border-t-2 border-ink pt-2 font-display text-lg">
                <span>Total</span>
                <span>{formatMoney(totalCents)}</span>
              </div>
            </div>
            <ComicButton asChild tone="primary" className="mt-4 w-full">
              <Link to="/cart">Review your cart</Link>
            </ComicButton>
            <p className="mt-3 text-xs text-pretty text-muted-foreground">
              {ticketCount} {ticketCount === 1 ? 'ticket' : 'tickets'} in your cart. Checkout is
              unavailable until secure payments are configured.
            </p>
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t-[3px] border-ink bg-background/90 p-3 backdrop-blur-xl md:hidden">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              {count} {count === 1 ? 'item' : 'items'} in cart
            </p>
            <p className="font-display text-xl leading-tight">{formatMoney(totalCents)}</p>
          </div>
          <ComicButton asChild tone="primary" className="shrink-0">
            <Link to="/cart">Review cart</Link>
          </ComicButton>
        </div>
      </div>
    </div>
  );
}
