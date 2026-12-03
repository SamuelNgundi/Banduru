import { cn } from '@/lib/utils';

/** Black ticker strip with a seamless loop. Freezes under reduced motion. */
export function ComicTicker({ items, className }: { items: string[]; className?: string }) {
  const loop = [...items, ...items];

  return (
    <div className={cn('overflow-hidden border-y-[3px] border-ink bg-ink py-2 text-paper', className)}>
      <div className="marquee-track">
        {loop.map((item, index) => (
          <span
            key={`${item}-${index}`}
            className="flex shrink-0 items-center gap-4 px-4 font-comic text-base uppercase tracking-[0.14em] md:text-lg"
          >
            {item}
            <span aria-hidden className="text-accent">
              ★
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
