import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, adminDeleteEvent, adminListEvents } from '@/lib/api';
import { useAsync } from '@/hooks/use-async';
import { formatDateRange, formatMoney } from '@/lib/format';
import type { AdminEvent } from '@/types';
import { ComicButton } from '@/components/comic/ComicButton';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-2 border-ink bg-secondary px-2 py-1.5">
      <p className="font-comic text-[9px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="font-display text-sm leading-tight">{value}</p>
    </div>
  );
}

export default function AdminEventsPage() {
  const { status, data, error, reload } = useAsync(adminListEvents, []);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const events = data ?? [];

  async function handleDelete(event: AdminEvent) {
    setDeletingId(event.id);
    try {
      await adminDeleteEvent(event.id);
      toast.success(`${event.title} deleted.`);
      reload();
    } catch (deleteError) {
      toast.error(deleteError instanceof ApiError ? deleteError.message : 'Could not delete that event.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Catalogue"
        title="Events"
        description="Create conventions, tune tiers and watch inventory move. Changes go live immediately."
        action={
          <ComicButton asChild tone="primary">
            <Link to="/admin/events/new">
              <Plus className="h-4 w-4" aria-hidden />
              New event
            </Link>
          </ComicButton>
        }
      />

      {status === 'loading' ? <LoadingPanel label="Loading events" rows={4} /> : null}

      {status === 'error' ? (
        <ErrorPanel
          title="Could not load events"
          message={error ?? 'The organizer API did not respond.'}
          onRetry={reload}
        />
      ) : null}

      {status === 'success' && events.length === 0 ? (
        <EmptyPanel
          title="No events yet"
          message="Publish your first convention and it will appear on the public board."
          action={
            <ComicButton asChild tone="primary">
              <Link to="/admin/events/new">Create an event</Link>
            </ComicButton>
          }
        />
      ) : null}

      {status === 'success' && events.length > 0 ? (
        <div className="space-y-4">
          {events.map((event) => (
            <article key={event.id} className="glass-panel-sm lift">
              <div className="flex flex-col gap-4 p-4 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg text-balance">{event.title}</h2>
                    <StickerBadge tone={event.status === 'published' ? 'green' : 'ink'} flat>
                      {event.status}
                    </StickerBadge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateRange(event.startsAt, event.endsAt, event.timezone)} · {event.venue},{' '}
                    {event.city}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">/events/{event.slug}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 md:w-72">
                  <Metric label="Capacity" value={String(event.capacity)} />
                  <Metric label="Sold" value={String(event.sold)} />
                  <Metric label="Gross" value={formatMoney(event.grossCents)} />
                </div>

                <div className="flex shrink-0 gap-2">
                  <ComicButton asChild tone="paper" size="sm">
                    <Link to={`/admin/events/${event.id}`}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      Edit
                    </Link>
                  </ComicButton>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <ComicButton tone="primary" size="sm" disabled={deletingId === event.id}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        Delete
                      </ComicButton>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="max-w-[calc(100%-2rem)] border-[3px] border-ink bg-card/90 backdrop-blur-xl md:max-w-lg">
                      <AlertDialogHeader>
                        <AlertDialogTitle className="font-display text-xl">
                          Delete {event.title}?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-pretty">
                          This removes the event and its tiers. Events with sold tickets cannot be
                          deleted — refund or archive them instead.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-none border-2 border-ink">Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDelete(event)}
                          className="rounded-none border-2 border-ink bg-primary text-primary-foreground hover:bg-primary/90"
                        >
                          Delete event
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t-2 border-ink/20 px-4 py-3">
                {event.tiers.length === 0 ? (
                  <span className="text-xs text-muted-foreground">No tiers yet.</span>
                ) : (
                  event.tiers.map((tier) => (
                    <span
                      key={tier.id}
                      className="border-2 border-ink bg-secondary px-2 py-1 text-[11px] font-medium"
                    >
                      {tier.name} · {tier.sold}/{tier.capacity}
                    </span>
                  ))
                )}
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}
