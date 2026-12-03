import { ArrowRight, Ticket } from 'lucide-react';
import { type MouseEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ComicBurst } from '@/components/comic/ComicBurst';
import { ComicButton } from '@/components/comic/ComicButton';
import { ComicTicker } from '@/components/comic/ComicTicker';
import { CountUp } from '@/components/comic/CountUp';
import { Reveal } from '@/components/comic/Reveal';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { TicketCountdown } from '@/components/comic/TicketCountdown';
import { EventCard } from '@/components/events/EventCard';
import { useAsync } from '@/hooks/use-async';
import { fetchCountdownTarget, fetchEvents } from '@/lib/api';
import { cn } from '@/lib/utils';

const TICKER = [
  'Artist alley',
  'Cosplay runway',
  'Indie games',
  'Midnight ramen',
  'Zine fair',
  'Mecha brackets',
  'Idol stage',
];

const BARS = [3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 1, 2, 3, 1, 4, 2, 1, 3, 2, 4, 1, 3, 2, 1];

const STEP_TONES = [
  'bg-primary text-primary-foreground',
  'bg-panel-blue text-paper',
  'bg-panel-purple text-paper',
];

const PALETTE = [
  { name: 'R', className: 'bg-primary text-primary-foreground' },
  { name: 'O', className: 'bg-panel-orange text-paper' },
  { name: 'Y', className: 'bg-accent text-accent-foreground' },
  { name: 'G', className: 'bg-panel-green text-paper' },
  { name: 'T', className: 'bg-panel-teal text-paper' },
  { name: 'P', className: 'bg-panel-purple text-paper' },
];

const STEPS = [
  {
    title: 'Pick a con',
    body: 'Browse published conventions and choose from the ticket options their organizers list.',
  },
  {
    title: 'Build your cart',
    body: 'Mix tickets with comics, merch and accessories. Product stock is managed by organizers.',
  },
  {
    title: 'Checkout when ready',
    body: 'Your cart is ready to review. Secure online checkout will be enabled once payment processing is configured.',
  },
];

function statValue(value: number | string) {
  if (typeof value === 'string') return value;
  return value > 0 ? <CountUp value={value} /> : '—';
}

export default function HomePage() {
  const navigate = useNavigate();
  const [activeBurst, setActiveBurst] = useState<'browse' | 'cart' | null>(null);
  const burstTimeout = useRef<number | null>(null);
  const cartNavigationTimeout = useRef<number | null>(null);
  const { status, data, error, reload } = useAsync(fetchEvents, []);
  const countdown = useAsync(fetchCountdownTarget, []);
  const events = data ?? [];
  const targetAt = countdown.status === 'success' ? countdown.data.targetAt : null;
  const tierCount = events.reduce((sum, event) => sum + event.tiers.length, 0);

  useEffect(() => () => {
    if (burstTimeout.current !== null) window.clearTimeout(burstTimeout.current);
    if (cartNavigationTimeout.current !== null) window.clearTimeout(cartNavigationTimeout.current);
  }, []);

  function showBurst(target: 'browse' | 'cart') {
    if (burstTimeout.current !== null) window.clearTimeout(burstTimeout.current);
    setActiveBurst(target);
    burstTimeout.current = window.setTimeout(() => setActiveBurst(null), 800);
  }

  function handleCartClick(event: MouseEvent<HTMLAnchorElement>) {
    showBurst('cart');
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;

    event.preventDefault();
    if (cartNavigationTimeout.current !== null) window.clearTimeout(cartNavigationTimeout.current);
    cartNavigationTimeout.current = window.setTimeout(() => navigate('/cart'), 320);
  }

  return (
    <div>
      <section className="hero-splash relative overflow-hidden border-b-[3px] border-ink paper-grain">
        <div
          aria-hidden
          className="print-hide pointer-events-none absolute inset-0 hero-screentone opacity-50"
        />
        <div
          aria-hidden
          className="print-hide pointer-events-none absolute -left-32 top-0 h-[560px] w-[560px] hero-burst opacity-80 md:-left-20 md:-top-24 md:h-[820px] md:w-[820px]"
        />
        <div
          aria-hidden
          className="print-hide pointer-events-none absolute -right-40 top-1/2 hidden h-[620px] w-[620px] -translate-y-1/2 md:block"
        >
          <div className="absolute inset-0 rounded-full bg-accent opacity-30" />
          <div className="absolute inset-0 rounded-full hero-sun opacity-70" />
          <div className="absolute -inset-16 rounded-full hero-rays opacity-60" />
          <div className="absolute inset-0 rounded-full border-[3px] border-ink opacity-25" />
        </div>
        <div
          aria-hidden
          className="print-hide pointer-events-none absolute bottom-8 left-8 hidden h-16 w-24 rotate-[-8deg] border-[3px] border-ink bg-panel-purple opacity-20 md:block"
        />
        <div
          aria-hidden
          className="print-hide pointer-events-none absolute right-12 top-10 hidden h-12 w-20 rotate-[10deg] border-[3px] border-ink bg-panel-orange opacity-20 md:block"
        />
        <div
          aria-hidden
          className="print-hide pointer-events-none absolute left-4 top-4 hidden h-4 w-4 border-l-2 border-t-2 border-ink opacity-30 md:block"
        />
        <div
          aria-hidden
          className="print-hide pointer-events-none absolute right-4 top-4 hidden h-4 w-4 border-r-2 border-t-2 border-ink opacity-30 md:block"
        />
        <div
          aria-hidden
          className="print-hide pointer-events-none absolute bottom-4 left-4 hidden h-4 w-4 border-b-2 border-l-2 border-ink opacity-30 md:block"
        />
        <div
          aria-hidden
          className="print-hide pointer-events-none absolute bottom-4 right-4 hidden h-4 w-4 border-b-2 border-r-2 border-ink opacity-30 md:block"
        />
        <div className="relative z-10 mx-auto grid w-full max-w-7xl gap-10 px-4 py-10 md:grid-cols-[1.1fr_0.9fr] md:items-center md:px-6 md:py-16">
          <div className="min-w-0">
            <div className="enter">
              <StickerBadge tone="red">2026 / 27 season</StickerBadge>
            </div>
            <h1
              className="enter mt-5 text-5xl leading-[0.92] text-balance md:text-7xl"
              style={{ animationDelay: '80ms' }}
            >
              GET IN.
              <br />
              <span className="inline-block bg-accent px-2 text-accent-foreground">GEEK OUT.</span>
            </h1>
            <p
              className="enter mt-5 max-w-prose text-base text-pretty text-muted-foreground md:text-lg"
              style={{ animationDelay: '160ms' }}
            >
              Browse conventions, comics and fandom gear in one place. Add tickets or shop finds to
              your cart; secure online checkout is coming after payment processing is configured.
            </p>
            <div
              className="enter relative mt-7 w-full md:w-fit"
              style={{ animationDelay: '240ms' }}
            >
              <div className="flex flex-col gap-3 md:flex-row">
                <ComicButton asChild tone="primary" size="lg" className="relative">
                  <a href="#conventions" onClick={() => showBurst('browse')}>
                    Browse conventions
                    <ArrowRight className="h-4 w-4" aria-hidden />
                    {activeBurst === 'browse' ? (
                      <ComicBurst
                        word="BAM!"
                        tone="red"
                        rotation={-8}
                        className="print-hide comic-burst-pop absolute -left-12 -top-10 z-20"
                      />
                    ) : null}
                  </a>
                </ComicButton>
                <ComicButton asChild tone="paper" size="lg" className="relative">
                  <Link to="/cart" onClick={handleCartClick}>
                    Your cart
                    {activeBurst === 'cart' ? (
                      <ComicBurst
                        word="POW!"
                        tone="yellow"
                        rotation={10}
                        className="print-hide comic-burst-pop absolute -right-12 -top-10 z-20"
                      />
                    ) : null}
                  </Link>
                </ComicButton>
              </div>
            </div>

            <dl
              className="enter mt-8 grid max-w-md grid-cols-3 gap-3"
              style={{ animationDelay: '320ms' }}
            >
              {[
                { label: 'Conventions', value: events.length, tone: 'text-primary' },
                { label: 'Ticket tiers', value: tierCount, tone: 'text-panel-blue' },
                { label: 'Shop categories', value: '3', tone: 'text-panel-purple' },
              ].map((stat) => (
                <div key={stat.label} className="glass-panel-sm px-3 py-2">
                  <dt className="font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    {stat.label}
                  </dt>
                  <dd className={cn('font-display text-xl leading-tight', stat.tone)}>
                    {statValue(stat.value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="float-slow relative mx-auto w-full max-w-sm md:max-w-none">
            <div aria-hidden className="absolute -left-3 -top-3 h-full w-full border-[3px] border-ink bg-panel-blue" />
            <div aria-hidden className="absolute -bottom-3 -right-3 h-full w-full border-[3px] border-ink bg-panel-orange" />
            <div className="relative rotate-[-2deg] border-[3px] border-ink bg-card p-5 shadow-ink-lg">
              <div className="flex items-center justify-between">
                <span className="font-comic text-xs uppercase tracking-[0.22em]">Admit one</span>
                <Ticket className="h-5 w-5" aria-hidden />
              </div>
              <p className="mt-3 font-display text-3xl leading-[0.95] md:text-4xl">
                BANDURU
                <br />
                SEASON PASS
              </p>
              <div className="mt-4 border-t-2 border-dashed border-ink/50 pt-3">
                <div className="flex justify-between font-comic text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                  <span>Row A</span>
                  <span>Seat 001</span>
                </div>
                <div className="mt-2 flex h-10 items-stretch gap-[3px]" aria-hidden>
                  {BARS.map((width, index) => (
                    <span
                      key={index}
                      className="bg-ink"
                      style={{ width: `${width}px`, opacity: index % 4 === 0 ? 1 : 0.7 }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <StickerBadge tone="yellow" className="absolute -bottom-4 -right-2 rotate-6">
              No refunds
            </StickerBadge>
          </div>
        </div>
      </section>

      {status === 'success' && countdown.status !== 'loading' && (events.length > 0 || targetAt) ? (
        <TicketCountdown events={events} targetAt={targetAt} />
      ) : null}
      {countdown.status === 'error' ? (
        <p role="alert" className="border-b-2 border-ink bg-secondary px-4 py-2 text-center text-xs">
          The custom countdown setting could not be loaded. Showing the next event countdown instead.
        </p>
      ) : null}

      <ComicTicker items={TICKER} />

      <section aria-label="Season palette" className="border-b-[3px] border-ink">
        <div className="grid grid-cols-2 md:grid-cols-6">
          {PALETTE.map((swatch) => (
            <div
              key={swatch.name}
              className={cn(
                'flex items-center justify-between gap-2 border-b-2 border-r-2 border-ink px-3 py-3',
                swatch.className,
              )}
            >
              <span className="font-comic text-[10px] uppercase tracking-[0.16em]">
                {swatch.name}
              </span>
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-current opacity-70" />
            </div>
          ))}
        </div>
      </section>

      <section id="conventions" className="mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-12 md:px-6 md:py-16">
        <Reveal>
          <SectionHeading
            eyebrow="Now boarding"
            title="Upcoming conventions"
            description="Every listing is live inventory. If a tier says sold out, it is sold out."
            action={
              <span className="glass-panel-sm inline-block bg-panel-lime px-3 py-2 font-comic text-xs uppercase tracking-[0.16em] text-ink">
                {events.length} cons on the board
              </span>
            }
          />
        </Reveal>

        {status === 'loading' ? (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <div className="md:col-span-2">
              <LoadingPanel label="Printing the board" rows={4} />
            </div>
            <LoadingPanel label="Inking" rows={4} />
          </div>
        ) : null}

        {status === 'error' ? (
          <ErrorPanel
            className="mt-8"
            title="The board did not print"
            message={error ?? 'We could not load the convention list.'}
            onRetry={reload}
          />
        ) : null}

        {status === 'success' && events.length === 0 ? (
          <EmptyPanel
            className="mt-8"
            title="No conventions on sale"
            message="The board is empty right now. Check back soon, or open the organizer console to publish one."
            action={
              <ComicButton asChild tone="primary">
                <Link to="/admin/events/new">Create an event</Link>
              </ComicButton>
            }
          />
        ) : null}

        {status === 'success' && events.length > 0 ? (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {events.map((event, index) => (
              <Reveal
                key={event.id}
                delay={index * 80}
                className={cn('h-full', index === 0 && 'md:col-span-2')}
              >
                <EventCard event={event} featured={index === 0} />
              </Reveal>
            ))}
          </div>
        ) : null}
      </section>

      <section className="border-y-[3px] border-ink bg-secondary/60">
        <div className="mx-auto w-full max-w-7xl px-4 py-12 md:px-6 md:py-16">
          <Reveal>
            <SectionHeading eyebrow="Three steps" title="From scroll to sticker" />
          </Reveal>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <Reveal
                as="li"
                key={step.title}
                delay={index * 90}
                className="relative glass-panel p-5 pt-7"
              >
                <span
                  className={cn(
                    'absolute -left-3 -top-3 flex h-10 w-10 items-center justify-center border-[3px] border-ink font-display text-lg shadow-ink-sm',
                    STEP_TONES[index % STEP_TONES.length],
                  )}
                >
                  {index + 1}
                </span>
                <h3 className="text-lg text-balance">{step.title}</h3>
                <p className="mt-2 text-sm text-pretty text-muted-foreground">{step.body}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
