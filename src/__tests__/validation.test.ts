import { describe, expect, it } from 'vitest';
import {
  centsToPriceInput,
  eventFormSchema,
  parsePriceToCents,
  slugify,
  tierFormSchema,
} from '@/lib/validation';
import { formatMoney } from '@/lib/format';

describe('eventFormSchema', () => {
  const validEvent = {
    title: 'Neo Tokyo Nightfall',
    slug: 'neo-tokyo-nightfall',
    tagline: 'Three days of ink.',
    description: 'A convention.',
    venue: 'Metro Convention Centre',
    city: 'Toronto',
    timezone: 'America/Toronto',
    startsAt: '2026-12-11T10:00',
    endsAt: '2026-12-13T20:00',
    heroImageUrl: '',
    accent: 'red',
    status: 'published',
  };

  it('accepts a valid event', () => {
    expect(eventFormSchema.safeParse(validEvent).success).toBe(true);
  });

  it('rejects an end before the start', () => {
    const result = eventFormSchema.safeParse({ ...validEvent, endsAt: '2026-12-10T20:00' });
    expect(result.success).toBe(false);
  });

  it('rejects an uppercase slug', () => {
    const result = eventFormSchema.safeParse({ ...validEvent, slug: 'Neo-Tokyo' });
    expect(result.success).toBe(false);
  });

  it('rejects an unknown accent', () => {
    const result = eventFormSchema.safeParse({ ...validEvent, accent: 'teal' });
    expect(result.success).toBe(false);
  });
});

describe('tierFormSchema', () => {
  it('accepts a valid tier', () => {
    expect(
      tierFormSchema.safeParse({
        name: 'Weekend pass',
        description: 'Both days.',
        price: '45.00',
        capacity: '120',
        kind: 'admission',
      }).success,
    ).toBe(true);
  });

  it('rejects a non-numeric capacity', () => {
    expect(
      tierFormSchema.safeParse({
        name: 'Weekend pass',
        description: '',
        price: '45',
        capacity: 'lots',
        kind: 'admission',
      }).success,
    ).toBe(false);
  });

  it('rejects a price with three decimals', () => {
    expect(
      tierFormSchema.safeParse({
        name: 'Weekend pass',
        description: '',
        price: '45.001',
        capacity: '10',
        kind: 'admission',
      }).success,
    ).toBe(false);
  });
});

describe('formatting helpers', () => {
  it('formats integer minor units as Kenyan shillings', () => {
    expect(formatMoney(585000)).toBe('KSh 5,850');
    expect(formatMoney(12550)).toBe('KSh 125.5');
  });

  it('slugifies titles', () => {
    expect(slugify('Neo Tokyo: Nightfall!')).toBe('neo-tokyo-nightfall');
    expect(slugify('  Café  Comiket  ')).toBe('cafe-comiket');
  });

  it('round-trips prices through cents', () => {
    expect(parsePriceToCents('45')).toBe(4500);
    expect(parsePriceToCents('45.5')).toBe(4550);
    expect(parsePriceToCents('45.05')).toBe(4505);
    expect(centsToPriceInput(4550)).toBe('45.50');
  });

});
