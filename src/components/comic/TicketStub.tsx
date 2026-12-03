import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface TicketStubProps {
  children: ReactNode;
  stub: ReactNode;
  className?: string;
  stubClassName?: string;
}

/**
 * Paper ticket with a dashed perforation and punched notches. The perforation
 * runs horizontally on mobile and vertically from md upward.
 */
export function TicketStub({ children, stub, className, stubClassName }: TicketStubProps) {
  return (
    <div className={cn('relative flex flex-col glass-panel md:flex-row', className)}>
      <div className="min-w-0 flex-1 p-4 md:p-5">{children}</div>
      <div
        className={cn(
          'relative flex shrink-0 items-center justify-between gap-3 border-t-2 border-dashed border-ink/50 p-4 md:w-44 md:flex-col md:justify-center md:border-l-2 md:border-t-0',
          stubClassName,
        )}
      >
        <span aria-hidden className="notch -left-[11px] -top-[11px] md:hidden" />
        <span aria-hidden className="notch -right-[11px] -top-[11px] md:hidden" />
        <span aria-hidden className="notch hidden md:-left-[11px] md:-top-[11px] md:block" />
        <span aria-hidden className="notch hidden md:-bottom-[11px] md:-left-[11px] md:block" />
        {stub}
      </div>
    </div>
  );
}
