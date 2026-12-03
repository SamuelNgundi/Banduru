import type { IssuedTicket } from '@/types';
import { slugify, triggerDownload } from '@/lib/download';

const DEFAULT_DURATION_MS = 3 * 60 * 60 * 1000;

function toIcsStamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Builds a single-event iCalendar file for a ticket, or null when it has no date. */
export function buildTicketIcs(ticket: IssuedTicket): string | null {
  if (!ticket.eventStartsAt) return null;

  const startMs = new Date(ticket.eventStartsAt).getTime();
  if (Number.isNaN(startMs)) return null;

  const endMs = ticket.eventEndsAt ? new Date(ticket.eventEndsAt).getTime() : startMs + DEFAULT_DURATION_MS;
  const location = [ticket.venue, ticket.city].filter(Boolean).join(', ');
  const description = [
    `${ticket.tierName} ticket`,
    `Code: ${ticket.code}`,
    `Attendee: ${ticket.attendeeName}`,
    'Bring photo ID. One code per seat.',
  ].join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Banduru//Ticket Checkout//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ticket.code}@banduru.events`,
    `DTSTAMP:${toIcsStamp(new Date().toISOString())}`,
    `DTSTART:${toIcsStamp(ticket.eventStartsAt)}`,
    `DTEND:${toIcsStamp(new Date(endMs).toISOString())}`,
    `SUMMARY:${escapeIcs(ticket.eventTitle)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    location ? `LOCATION:${escapeIcs(location)}` : '',
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  return lines.join('\r\n');
}

/** Downloads the ticket as an .ics file. Returns false when there is no date. */
export function downloadTicketIcs(ticket: IssuedTicket): boolean {
  const ics = buildTicketIcs(ticket);
  if (!ics) return false;

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${slugify(ticket.eventTitle)}-${ticket.code}.ics`);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
