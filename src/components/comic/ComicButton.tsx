import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * Rubber-stamp button: 3px ink outline, hard offset shadow, and a visible
 * 4px depression on press. The press animation is disabled by the global
 * reduced-motion rule in index.css.
 */
const comicButtonVariants = cva(
  'stamp inline-flex select-none items-center justify-center gap-2 whitespace-nowrap border-[3px] border-ink font-display uppercase tracking-[0.04em] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none',
  {
    variants: {
      tone: {
        primary: 'bg-primary text-primary-foreground shadow-ink hover:bg-primary/90',
        accent: 'bg-accent text-accent-foreground shadow-ink hover:bg-accent/90',
        ink: 'bg-ink text-paper shadow-[4px_4px_0_0_hsl(var(--primary))] hover:bg-ink/90',
        paper: 'bg-card text-foreground shadow-ink hover:bg-secondary',
      },
      size: {
        sm: 'h-9 px-3 text-[11px]',
        md: 'h-11 px-5 text-xs',
        lg: 'h-14 px-7 text-sm',
        icon: 'h-11 w-11',
      },
    },
    defaultVariants: {
      tone: 'primary',
      size: 'md',
    },
  },
);

export interface ComicButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof comicButtonVariants> {
  asChild?: boolean;
}

export const ComicButton = React.forwardRef<HTMLButtonElement, ComicButtonProps>(
  ({ className, tone, size, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? 'button')}
        className={cn(comicButtonVariants({ tone, size }), className)}
        {...props}
      />
    );
  },
);
ComicButton.displayName = 'ComicButton';
