import { useState } from 'react';
import { CalendarDays, CalendarPlus, Download, MapPin, Ticket as TicketIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { IssuedTicket } from '@/types';
import { formatDateLong, formatTime } from '@/lib/format';
import { downloadTicketIcs } from '@/lib/calendar';
import { downloadQrBadge } from '@/lib/qr-badge';
import { TicketStub } from '@/components/comic/TicketStub';
import QRCodeDataUrl from '@/components/ui/qrcodedataurl';
import { cn } from '@/lib/utils';

const actionClass =
  'inline-flex min-h-11 w-full items-center justify-center gap-1.5 border-2 border-ink bg-card px-2 font-comic text-[10px] uppercase tracking-[0.12em] shadow-ink-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50';

interface TicketCardProps {
  ticket: IssuedTicket;
  orderNumber: string;
  className?: string;
}

/**
 * Print-ready ticket: perforated stub, QR badge, and per-ticket actions for
 * downloading the QR as a PNG or adding the convention to a calendar.
 */
export function TicketCard({ ticket, orderNumber, className }: TicketCardProps) {
  const [busy, setBusy] = useState<'qr' | 'ics' | null>(null);
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const hasCalendar = Boolean(ticket.eventStartsAt);

  async function handleQrDownload() {
    setBusy('qr');
    try {
      await downloadQrBadge(ticket);
      toast.success('QR badge downloaded', { description: `${ticket.code}-qr.png` });
    } catch {
      toast.error('Could not build the QR badge. Try again.');
    } finally {
      setBusy(null);
    }
  }

  function handleCalendar() {
    setBusy('ics');
    const ok = downloadTicketIcs(ticket);
    setBusy(null);
    if (ok) {
      toast.success('Calendar file downloaded', {
        description: 'Open the .ics file to add the convention to your calendar.',
      });
    } else {
      toast.error('This ticket has no event date to add.');
    }
  }

  return (
    <article
      className={cn('ticket-card', className)}
      aria-label={`Ticket ${ticket.code} for ${ticket.eventTitle}`}
    >
      <TicketStub
        className="ticket-print"
        stubClassName="md:w-44"
        stub={
          <div className="flex w-full items-center gap-3 md:flex-col md:gap-2">
            <div className="shrink-0 border-2 border-ink bg-white p-1">
              <QRCodeDataUrl text={ticket.code} width={96} />
            </div>
            <div className="min-w-0 flex-1 md:w-full md:flex-none">
              <p className="font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                Scan at door
              </p>
              <div className="print-hide mt-2 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleQrDownload}
                  disabled={busy === 'qr'}
                  className={actionClass}
                >
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {busy === 'qr' ? 'Building…' : 'QR badge'}
                </button>
                <button
                  type="button"
                  onClick={handleCalendar}
                  disabled={!hasCalendar || busy === 'ics'}
                  className={actionClass}
                  title={hasCalendar ? undefined : 'No event date on this ticket'}
                >
                  <CalendarPlus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {busy === 'ics' ? 'Adding…' : 'Add to calendar'}
                </button>
              </div>
            </div>
          </div>
        }
      >
        <p className="font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          {ticket.eventTitle}
        </p>
        <p className="mt-1 font-display text-lg leading-tight">{ticket.tierName}</p>
        <p className="mt-2 text-sm">
          <span className="text-muted-foreground">Attendee:</span> {ticket.attendeeName}
        </p>
        {ticket.eventStartsAt ? (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {formatDateLong(ticket.eventStartsAt, localZone)} ·{' '}
            {formatTime(ticket.eventStartsAt, localZone)}
          </p>
        ) : null}
        {ticket.venue ? (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {ticket.venue}, {ticket.city}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="inline-flex items-center gap-1.5 border-2 border-ink bg-secondary px-2 py-1 font-mono text-[11px] tracking-[0.12em]">
            <TicketIcon className="h-3.5 w-3.5" aria-hidden />
            {ticket.code}
          </p>
          <p className="font-comic text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            Order {orderNumber}
          </p>
        </div>
      </TicketStub>
    </article>
  );
}
