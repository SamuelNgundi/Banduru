import { CalendarClock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { ConventionEvent } from '@/types';

const UNITS = [
  { key: 'days', label: 'Days', block: 'bg-primary text-primary-foreground' },
  { key: 'hours', label: 'Hrs', block: 'bg-panel-blue text-paper' },
  { key: 'minutes', label: 'Min', block: 'bg-accent text-accent-foreground' },
  { key: 'seconds', label: 'Sec', block: 'bg-panel-green text-paper' },
] as const;

type UnitKey = (typeof UNITS)[number]['key'];

function splitRemaining(ms: number): Record<UnitKey, number> {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

function pad(value: number) {
  return value.toString().padStart(2, '0');
}

interface TicketCountdownProps {
  events: ConventionEvent[];
  targetAt?: string | null;
  className?: string;
}

export function TicketCountdown({ events, targetAt, className }: TicketCountdownProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const next = useMemo(() => {
    if (targetAt) return undefined;
    return events
      .filter((event) => new Date(event.startsAt).getTime() > now)
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0];
  }, [events, now, targetAt]);

  const customTarget = targetAt ? new Date(targetAt) : null;
  if (customTarget && Number.isNaN(customTarget.getTime())) return null;
  if (!customTarget && !next) return null;

  const targetIso = customTarget ? customTarget.toISOString() : next!.startsAt;
  const target = customTarget ? customTarget.getTime() : new Date(next!.startsAt).getTime();
  const remaining = splitRemaining(target - now);
  let dateLabel: string;
  try {
    const dateOptions: Intl.DateTimeFormatOptions = {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: customTarget ? undefined : next!.timezone || undefined,
    };
    if (customTarget) dateOptions.year = 'numeric';
    dateLabel = new Intl.DateTimeFormat('en-US', dateOptions).format(new Date(targetIso));
  } catch {
    const dateOptions: Intl.DateTimeFormatOptions = {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    };
    if (customTarget) dateOptions.year = 'numeric';
    dateLabel = new Intl.DateTimeFormat('en-US', dateOptions).format(new Date(targetIso));
  }

  return (
    <section
      aria-label={customTarget ? 'Countdown to selected date and time' : 'Countdown to the next convention'}
      className={cn('border-b-[3px] border-ink bg-ink text-paper', className)}
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-5 md:flex-row md:items-center md:justify-between md:px-6">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-comic text-[11px] uppercase tracking-[0.22em] text-accent">
            <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
            {customTarget ? 'Countdown to your chosen time' : 'Next gate opens'}
          </p>
          <p className="mt-1 truncate font-display text-xl leading-tight md:text-2xl">
            {customTarget ? 'The moment is getting closer' : next!.title}
          </p>
          <p className="mt-1 text-xs text-paper/70">
            {customTarget ? `${dateLabel} · Your local time` : `${dateLabel} · ${next!.city}`}
          </p>
        </div>

        <div className="flex shrink-0 items-stretch gap-2" role="timer" aria-live="off">
          {UNITS.map((unit) => (
            <div
              key={unit.key}
              className={cn(
                'flex min-w-[62px] flex-col items-center border-2 border-paper/80 px-2 py-1.5 shadow-[3px_3px_0_0_hsl(var(--paper)/0.35)]',
                unit.block,
              )}
            >
              <span className="font-display text-2xl leading-none tabular-nums md:text-3xl">
                {pad(remaining[unit.key])}
              </span>
              <span className="mt-1 font-comic text-[9px] uppercase tracking-[0.18em]">
                {unit.label}
              </span>
            </div>
          ))}
        </div>
      </div>
      <p className="sr-only">
        {remaining.days} days, {remaining.hours} hours, {remaining.minutes} minutes and{' '}
        {remaining.seconds} seconds until {customTarget ? 'the selected date and time' : next!.title}.
      </p>
    </section>
  );
}
