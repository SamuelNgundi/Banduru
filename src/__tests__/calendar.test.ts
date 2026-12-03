import { describe, expect, it } from 'vitest';
import { buildTicketIcs } from '@/lib/calendar';
import type { IssuedTicket } from '@/types';

const ticket: IssuedTicket = {
  code: 'TKT-ABC123',
  tierName: 'Day Pass',
  eventTitle: 'Neon Alley Con',
  attendeeName: 'Ada Lovelace',
  eventStartsAt: '2027-02-19T18:00:00.000Z',
  eventEndsAt: '2027-02-21T02:00:00.000Z',
  venue: 'Pier 9 Pavilion',
  city: 'Los Angeles',
};

describe('ticket calendar export', () => {
  it('builds a VEVENT with start, end, summary and location', () => {
    const ics = buildTicketIcs(ticket);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('DTSTART:20270219T180000Z');
    expect(ics).toContain('DTEND:20270221T020000Z');
    expect(ics).toContain('SUMMARY:Neon Alley Con');
    expect(ics).toContain('LOCATION:Pier 9 Pavilion\\, Los Angeles');
    expect(ics).toContain('UID:TKT-ABC123@banduru.events');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('falls back to a three hour block when no end time exists', () => {
    const ics = buildTicketIcs({ ...ticket, eventEndsAt: undefined });
    expect(ics).toContain('DTEND:20270219T210000Z');
  });

  it('returns null when the ticket has no start date', () => {
    expect(buildTicketIcs({ ...ticket, eventStartsAt: undefined })).toBeNull();
  });
});
