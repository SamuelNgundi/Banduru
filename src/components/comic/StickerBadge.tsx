import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type StickerTone = 'red' | 'yellow' | 'blue' | 'green' | 'purple' | 'ink' | 'paper';

const toneClasses: Record<StickerTone, string> = {
  red: 'bg-primary text-primary-foreground',
  yellow: 'bg-accent text-accent-foreground',
  blue: 'bg-panel-blue text-paper',
  green: 'bg-panel-green text-paper',
  purple: 'bg-panel-purple text-paper',
  ink: 'bg-ink text-paper',
  paper: 'bg-card text-foreground',
};

interface StickerBadgeProps {
  children: ReactNode;
  tone?: StickerTone;
  className?: string;
  /** Straighten the sticker when it sits inside dense UI. */
  flat?: boolean;
}

export function StickerBadge({ children, tone = 'yellow', className, flat = false }: StickerBadgeProps) {
  return (
    <span
      className={cn(
        'sticker text-[11px] leading-none',
        toneClasses[tone],
        flat && 'rotate-0',
        className,
      )}
    >
      {children}
    </span>
  );
}
