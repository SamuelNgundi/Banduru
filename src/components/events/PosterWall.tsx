import { Link } from 'react-router-dom';
import type { ConventionEvent } from '@/types';
import { cn } from '@/lib/utils';

/**
 * Screen-printed posters generated for each convention. Keyed by slug so a new
 * event without a poster still falls back to its hero image.
 */
const POSTERS: Record<string, string> = {
  'neo-tokyo-nightfall': '/posters/neo-tokyo-nightfall.jpg',
  'ink-and-thunder-expo': '/posters/ink-and-thunder-expo.jpg',
  'sakura-circuit': '/posters/sakura-circuit.jpg',
  'mecha-mayhem-con': '/posters/mecha-mayhem-con.jpg',
  'panel-panic-festival': '/posters/panel-panic-festival.jpg',
};

const TILTS = ['-rotate-2', 'rotate-1', '-rotate-1', 'rotate-2', '-rotate-2'];

export function PosterWall({ events }: { events: ConventionEvent[] }) {
  if (events.length === 0) return null;

  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-5 md:gap-5">
      {events.map((event, index) => (
        <li key={event.id} className={cn(index === 0 && 'col-span-2 md:col-span-1')}>
          <Link
            to={`/events/${event.slug}`}
            className={cn(
              'group block h-full border-[3px] border-ink bg-card shadow-ink transition-transform duration-200 hover:-translate-y-1 hover:rotate-0 focus-visible:rotate-0',
              TILTS[index % TILTS.length],
            )}
          >
            <div className="relative aspect-[2/3] overflow-hidden border-b-[3px] border-ink">
              <img
                src={POSTERS[event.slug] ?? event.heroImageUrl}
                alt={`${event.title} festival poster`}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 halftone-soft opacity-25"
              />
            </div>
            <div className="bg-paper px-2 py-2">
              <p className="font-display text-sm leading-tight text-balance">{event.title}</p>
              <p className="mt-1 font-comic text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                {event.city}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
