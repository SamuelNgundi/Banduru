import { describe, expect, it } from 'vitest';
import {
  buildTicketEmail,
  formatKes,
  resolveSiteUrl,
  type EmailOrder,
} from '../../server/ticket-email';

const order: EmailOrder = {
  orderNumber: 'BND-F74221AA',
  buyerName: 'Ada Lovelace',
  buyerEmail: 'ada@example.com',
  totalCents: 12500,
  createdAt: '2026-11-23T18:03:48.914Z',
  items: [
    { tierName: 'Weekend Pass', eventTitle: 'Neon Alley Con', quantity: 2, unitPriceCents: 6150 },
  ],
  tickets: [
    {
      code: 'TKT-AAA111',
      tierName: 'Weekend Pass',
      eventTitle: 'Neon Alley Con',
      attendeeName: 'Ada Lovelace',
      eventStartsAt: '2027-02-19T18:00:00.000Z',
      venue: 'Pier 9 Pavilion',
      city: 'Los Angeles',
      timezone: 'America/Los_Angeles',
    },
    {
      code: 'TKT-BBB222',
      tierName: 'Weekend Pass',
      eventTitle: 'Neon Alley Con',
      attendeeName: 'Grace Hopper',
      eventStartsAt: '2027-02-19T18:00:00.000Z',
      venue: 'Pier 9 Pavilion',
      city: 'Los Angeles',
      timezone: 'America/Los_Angeles',
    },
  ],
};

describe('ticket confirmation email', () => {
  it('addresses the buyer and lists every ticket code', () => {
    const email = buildTicketEmail(order, 'https://banduru.example');
    expect(email.to).toBe('ada@example.com');
    expect(email.subject).toBe('Your Banduru tickets — BND-F74221AA');
    expect(email.body).toContain('Hi Ada Lovelace,');
    expect(email.body).toContain('TKT-AAA111');
    expect(email.body).toContain('TKT-BBB222');
    expect(email.body).toContain('Grace Hopper');
    expect(email.body).toContain('Total paid: KSh 125');
  });

  it('links to the printable order page when a site url is known', () => {
    const email = buildTicketEmail(order, 'https://banduru.example');
    expect(email.body).toContain('https://banduru.example/order/BND-F74221AA');
  });

  it('falls back to the order number when no site url is known', () => {
    const email = buildTicketEmail(order, null);
    expect(email.body).not.toContain('https://');
    expect(email.body).toContain('order number BND-F74221AA');
  });

  it('formats money in Kenyan shillings', () => {
    expect(formatKes(0)).toBe('KSh 0');
    expect(formatKes(615000)).toBe('KSh 6,150');
  });
});

describe('site url resolution', () => {
  it('prefers the configured url', () => {
    expect(resolveSiteUrl('https://evil.example', 'https://banduru.example/')).toBe(
      'https://banduru.example',
    );
  });

  it('accepts a platform origin', () => {
    expect(resolveSiteUrl('https://app-fzk9528wyewx.appmedo.com', null)).toBe(
      'https://app-fzk9528wyewx.appmedo.com',
    );
  });

  it('accepts localhost for development', () => {
    expect(resolveSiteUrl('http://localhost:5173', null)).toBe('http://localhost:5173');
  });

  it('rejects an unknown origin', () => {
    expect(resolveSiteUrl('https://evil.example', null)).toBeNull();
    expect(resolveSiteUrl('http://192.168.1.10:8080', null)).toBeNull();
  });
});
