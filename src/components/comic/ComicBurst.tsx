import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/** Seven-spike burst, drawn once so every badge shares the same silhouette. */
const BURST_POINTS =
  '94,50 75.2,62.1 77.4,84.4 56.2,77.3 40.2,92.9 32.5,71.9 10.3,69.1 22,50 10.3,30.9 32.5,28.1 40.2,7.1 56.2,22.7 77.4,15.6 75.2,37.9';

const TONES = {
  yellow: { fill: 'fill-accent', text: 'text-accent-foreground' },
  red: { fill: 'fill-primary', text: 'text-primary-foreground' },
  blue: { fill: 'fill-panel-blue', text: 'text-paper' },
} as const;

interface ComicBurstProps {
  word: string;
  tone?: keyof typeof TONES;
  /** Base tilt in degrees; the hover bounce rotates around this value. */
  rotation?: number;
  className?: string;
}

/**
 * Pop-art onomatopoeia burst. Purely decorative: hidden from assistive tech and
 * transparent to pointer events, so it never blocks the control it sits on.
 */
export function ComicBurst({ word, tone = 'yellow', rotation = 0, className }: ComicBurstProps) {
  const palette = TONES[tone];

  return (
    <span
      aria-hidden
      style={{ '--burst-rot': `${rotation}deg` } as CSSProperties}
      className={cn(
        'comic-burst pointer-events-none relative inline-grid h-16 w-16 select-none place-items-center md:h-20 md:w-20',
        className,
      )}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" focusable="false">
        <polygon points={BURST_POINTS} transform="translate(4 4)" className="fill-ink" />
        <polygon
          points={BURST_POINTS}
          strokeWidth={3}
          strokeLinejoin="round"
          className={cn('stroke-ink', palette.fill)}
        />
      </svg>
      <span
        className={cn(
          'relative font-display text-sm uppercase leading-none tracking-[0.02em] md:text-base',
          palette.text,
        )}
      >
        {word}
      </span>
    </span>
  );
}
