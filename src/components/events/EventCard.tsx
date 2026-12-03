import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, MapPin } from 'lucide-react';
import type { ConventionEvent } from '@/types';
import { formatDateRange, formatMoneyShort } from '@/lib/format';
import { remaining } from '@/lib/inventory';
import { cn } from '@/lib/utils';
import { StickerBadge } from '@/components/comic/StickerBadge';

const accentBlock: Record<ConventionEvent['accent'], string> = {
  red: 'bg-primary text-primary-foreground',
  blue: 'bg-panel-blue text-paper',
  yellow: 'bg-accent text-accent-foreground',
  green: 'bg-panel-green text-paper',
  purple: 'bg-panel-purple text-paper',
};

export function eventStatus(event: ConventionEvent): { label: string; tone: 'red' | 'yellow' | 'green' | 'ink' } {
  const totalLeft = event.tiers.reduce((sum, tier) => sum + remaining(tier), 0);
  if (event.tiers.length === 0) return { label: 'Coming soon', tone: 'ink' };
  if (totalLeft === 0) return { label: 'Sold out', tone: 'red' };
  const anyLow = event.tiers.some((tier) => remaining(tier) > 0 && remaining(tier) <= 25);
  if (anyLow) return { label: 'Selling fast', tone: 'yellow' };
  return { label: 'On sale', tone: 'green' };
}

export function lowestPrice(event: ConventionEvent): number {
  const available = event.tiers.filter((tier) => remaining(tier) > 0);
  const pool = available.length > 0 ? available : event.tiers;
  if (pool.length === 0) return 0;
  return Math.min(...pool.map((tier) => tier.priceCents));
}

interface EventCardProps {
  event: ConventionEvent;
  featured?: boolean;
}

export function EventCard({ event, featured = false }: EventCardProps) {
  const status = eventStatus(event);
  const price = lowestPrice(event);
  const soldOut = status.label === 'Sold out';

  return (
    <article
      className={cn(
        'group relative flex h-full flex-col glass-panel lift',
        featured && 'md:col-span-2',
      )}
    >
      <Link
        to={`/events/${event.slug}`}
        aria-label={`View ${event.title} tickets and details`}
        className={cn(
          'relative block overflow-hidden border-b-[3px] border-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40',
          featured ? 'aspect-[16/10] md:aspect-[16/7]' : 'aspect-[4/3]',
        )}
      >
        {event.heroImageUrl ? (
          <img
            src={event.heroImageUrl}
            alt={`${event.title} convention floor`}
            loading={featured ? 'eager' : 'lazy'}
            className="h-full w-full object-cover transition-[filter] duration-300 group-hover:brightness-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-muted">
            <span className="font-display text-sm uppercase tracking-[0.2em] text-muted-foreground">
              Poster coming soon
            </span>
          </div>
        )}
        <div aria-hidden className="pointer-events-none absolute inset-0 halftone opacity-30" />
        <span aria-hidden className="card-sheen" />
        <div className="absolute left-3 top-3">
          <span
            className={cn(
              'inline-block border-2 border-ink px-2 py-1 font-comic text-[11px] uppercase tracking-[0.14em] shadow-ink-sm',
              accentBlock[event.accent],
            )}
          >
            {formatDateRange(event.startsAt, event.endsAt, event.timezone)}
          </span>
        </div>
        <div className="absolute right-3 top-3">
          <StickerBadge tone={status.tone} flat>
            {status.label}
          </StickerBadge>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4 md:p-5">
        <h3
          className={cn(
            'text-balance leading-[1.05]',
            featured ? 'text-2xl md:text-4xl' : 'text-xl md:text-2xl',
          )}
        >
          {event.title}
        </h3>
        <p className="mt-2 line-clamp-2 text-sm text-pretty text-muted-foreground">{event.tagline}</p>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {event.venue}, {event.city}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {event.tiers.length} ticket {event.tiers.length === 1 ? 'tier' : 'tiers'}
          </span>
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <div className="min-w-0">
            <p className="font-comic text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              {soldOut ? 'All tiers gone' : 'From'}
            </p>
            <p className="font-display text-2xl leading-none">{formatMoneyShort(price)}</p>
          </div>
          <Link
            to={`/events/${event.slug}`}
            className="inline-flex shrink-0 items-center gap-1 border-[3px] border-ink bg-ink px-3 py-2 font-display text-[11px] uppercase tracking-[0.1em] text-paper shadow-ink-primary transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
          >
            {soldOut ? 'Details' : 'Get tickets'}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </div>
      <div aria-hidden className={cn('h-2 border-t-2 border-ink', accentBlock[event.accent])} />
    </article>
  );
}
