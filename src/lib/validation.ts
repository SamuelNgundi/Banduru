import { z } from 'zod';

export const eventFormSchema = z
  .object({
    title: z.string().trim().min(2, 'Give the convention a title.').max(120),
    slug: z
      .string()
      .trim()
      .min(2, 'Add a URL slug.')
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, numbers and dashes only.'),
    tagline: z.string().trim().max(160, 'Keep the tagline under 160 characters.'),
    description: z.string().trim().max(4000, 'Keep the description under 4000 characters.'),
    venue: z.string().trim().min(2, 'Add a venue.').max(160),
    city: z.string().trim().min(2, 'Add a city.').max(80),
    timezone: z.string().trim().min(3).max(60),
    startsAt: z.string().min(1, 'Pick a start date and time.'),
    endsAt: z.string().min(1, 'Pick an end date and time.'),
    imageUrls: z.array(z.object({ url: z.string().trim().max(500) })).max(8),
    accent: z.enum(['red', 'blue', 'yellow', 'green', 'purple']),
    status: z.enum(['draft', 'published']),
  })
  .refine((data) => new Date(data.endsAt).getTime() > new Date(data.startsAt).getTime(), {
    message: 'The end must be after the start.',
    path: ['endsAt'],
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;

export const tierFormSchema = z.object({
  name: z.string().trim().min(2, 'Name the tier.').max(80),
  description: z.string().trim().max(400, 'Keep it under 400 characters.'),
  price: z
    .string()
    .trim()
    .regex(/^\d{1,5}(\.\d{1,2})?$/, 'Use a price like 45 or 45.00.'),
  capacity: z.string().trim().regex(/^\d{1,6}$/, 'Use a whole number.'),
  kind: z.enum(['admission', 'addon']),
});

export type TierFormValues = z.infer<typeof tierFormSchema>;

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function parsePriceToCents(value: string): number {
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(`${fraction}00`.slice(0, 2));
}

export function centsToPriceInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

