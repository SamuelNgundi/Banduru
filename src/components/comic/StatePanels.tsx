import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import { ComicButton } from './ComicButton';
import { cn } from '@/lib/utils';

export function LoadingPanel({ label = 'Loading', rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div className="ink-panel bg-card p-5" role="status" aria-live="polite">
      <p className="font-display text-xs uppercase tracking-[0.2em] text-muted-foreground">{label}…</p>
      <div className="mt-4 space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="h-12 animate-pulse border-2 border-ink/20 bg-muted"
            style={{ animationDelay: `${index * 80}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

export function ErrorPanel({
  title = 'That did not print',
  message,
  onRetry,
  className,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('ink-panel bg-card p-6', className)} role="alert">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center border-[3px] border-ink bg-primary text-primary-foreground">
          <AlertTriangle className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg text-balance">{title}</h2>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <ComicButton tone="paper" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden />
          Try again
        </ComicButton>
      ) : null}
    </div>
  );
}

export function EmptyPanel({
  title,
  message,
  action,
  className,
}: {
  title: string;
  message: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('ink-panel bg-card p-8 text-center', className)}>
      <span className="mx-auto flex h-14 w-14 items-center justify-center border-[3px] border-ink bg-accent text-accent-foreground shadow-ink-sm">
        <Inbox className="h-7 w-7" aria-hidden />
      </span>
      <h2 className="mt-4 text-xl text-balance">{title}</h2>
      <p className="mx-auto mt-2 max-w-prose text-sm text-pretty text-muted-foreground">{message}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}
