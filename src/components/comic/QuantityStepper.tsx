import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface QuantityStepperProps {
  value: number;
  max: number;
  min?: number;
  onChange: (value: number) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}

export function QuantityStepper({
  value,
  max,
  min = 0,
  onChange,
  label,
  disabled = false,
  className,
}: QuantityStepperProps) {
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < max;

  return (
    <div className={cn('inline-flex items-stretch border-[3px] border-ink bg-card', className)}>
      <button
        type="button"
        aria-label={`Remove one ${label}`}
        disabled={!canDecrease}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex h-11 w-11 items-center justify-center border-r-2 border-ink transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-4 w-4" aria-hidden />
      </button>
      <span
        aria-live="polite"
        className="flex h-11 min-w-11 items-center justify-center px-2 font-display text-base tabular-nums"
      >
        {value}
      </span>
      <button
        type="button"
        aria-label={`Add one ${label}`}
        disabled={!canIncrease}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-11 w-11 items-center justify-center border-l-2 border-ink transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
