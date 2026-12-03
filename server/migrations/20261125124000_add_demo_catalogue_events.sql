-- Extra catalogue fixtures for the public listing and organizer draft workflows.
insert into public.events (
  slug,
  title,
  tagline,
  description,
  venue,
  city,
  timezone,
  starts_at,
  ends_at,
  hero_image_url,
  accent,
  status
) values
(
  'cosplay-creator-weekend',
  'Cosplay Creator Weekend',
  'Build, repair and show off your next big look.',
  'A hands-on weekend for cosplay makers, prop builders and costume fans. Join repair clinics, enter the runway showcase, and meet independent armor and fabric artists.',
  'Rose City Expo Hall',
  'Portland',
  'America/Los_Angeles',
  '2027-09-17 09:00:00-07',
  '2027-09-19 18:00:00-07',
  '',
  'red',
  'published'
),
(
  'artist-alley-preview-night',
  'Artist Alley Preview Night',
  'A private draft listing for organizers to try the publish flow.',
  'Preview an event listing and ticket setup before making it visible to attendees.',
  'Rose City Expo Hall',
  'Portland',
  'America/Los_Angeles',
  '2027-09-16 17:00:00-07',
  '2027-09-16 22:00:00-07',
  '',
  'blue',
  'draft'
)
on conflict (slug) do nothing;

insert into public.ticket_tiers (
  event_id,
  name,
  description,
  price_cents,
  capacity,
  sold,
  kind,
  sort_order
)
select e.id, v.name, v.description, v.price_cents, v.capacity, v.sold, v.kind, v.sort_order
from public.events e
join (values
  ('cosplay-creator-weekend', 'Day Pass', 'Single-day access to the maker floor and runway.', 3200, 500, 360, 'admission', 1),
  ('cosplay-creator-weekend', 'Weekend Badge', 'Three days of panels, workshops and the runway showcase.', 7400, 250, 242, 'admission', 2),
  ('cosplay-creator-weekend', 'Creator Lounge VIP', 'Weekend access, lounge entry and a reserved runway seat.', 14500, 50, 50, 'admission', 3),
  ('cosplay-creator-weekend', 'Prop Repair Clinic', 'A bookable repair-clinic session. Admission ticket required.', 1800, 90, 10, 'addon', 4),
  ('artist-alley-preview-night', 'Preview Admission', 'Draft tier for checking the organizer editor and publishing workflow.', 1200, 100, 0, 'admission', 1),
  ('artist-alley-preview-night', 'Portfolio Review', 'Draft add-on tier; publish the event before it can be purchased.', 2500, 20, 0, 'addon', 2)
) as v(slug, name, description, price_cents, capacity, sold, kind, sort_order)
  on e.slug = v.slug
where not exists (
  select 1
  from public.ticket_tiers existing
  where existing.event_id = e.id and existing.name = v.name
);
