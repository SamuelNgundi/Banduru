-- Banduru core schema: conventions, ticket tiers, orders, issued tickets.
-- Inventory is enforced in the database so concurrent checkouts can never oversell.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  tagline text not null default '',
  description text not null default '',
  venue text not null,
  city text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  hero_image_url text not null default '',
  accent text not null default 'red' check (accent in ('red', 'blue', 'yellow', 'green', 'purple')),
  status text not null default 'published' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_date_order check (ends_at > starts_at)
);

create table public.ticket_tiers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  capacity integer not null check (capacity >= 0),
  sold integer not null default 0 check (sold >= 0),
  kind text not null default 'admission' check (kind in ('admission', 'addon')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  -- The hard guarantee: a tier can never hold more sold tickets than its capacity.
  constraint ticket_tiers_never_oversold check (sold <= capacity)
);

create index ticket_tiers_event_id_idx on public.ticket_tiers (event_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  buyer_name text not null,
  buyer_email text not null,
  subtotal_cents integer not null check (subtotal_cents >= 0),
  fee_cents integer not null default 0 check (fee_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  payment_ref text not null,
  payment_method text not null default 'mpesa_mock' check (payment_method in ('mpesa_mock', 'card_mock')),
  payment_phone text,
  card_last4 text check (card_last4 ~ '^[0-9]{4}$'),
  status text not null default 'paid' check (status in ('paid', 'refunded')),
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  tier_id uuid not null references public.ticket_tiers(id),
  event_id uuid not null references public.events(id),
  tier_name text not null,
  event_title text not null,
  unit_price_cents integer not null check (unit_price_cents >= 0),
  quantity integer not null check (quantity > 0)
);

create index order_items_order_id_idx on public.order_items (order_id);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  tier_id uuid not null references public.ticket_tiers(id),
  event_id uuid not null references public.events(id),
  code text not null unique,
  attendee_name text not null,
  created_at timestamptz not null default now()
);

create index tickets_order_id_idx on public.tickets (order_id);

-- Keep events.updated_at honest without trusting the client.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger events_touch_updated_at
before update on public.events
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Atomic checkout. Locks every requested tier in a deterministic order, so two
-- concurrent buyers can never both claim the last ticket and can never deadlock.
-- ---------------------------------------------------------------------------
create or replace function public.create_order(
  p_buyer_name text,
  p_buyer_email text,
  p_items jsonb,
  p_payment_ref text,
  p_card_last4 text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_order_number text;
  v_item record;
  v_tier public.ticket_tiers%rowtype;
  v_subtotal integer := 0;
  v_fee integer := 30000;
  v_total integer := 0;
  v_order_item_id uuid;
  v_ticket_code text;
  v_tickets jsonb := '[]'::jsonb;
  v_count integer := 0;
  v_i integer;
begin
  if p_buyer_name is null or char_length(btrim(p_buyer_name)) < 2 then
    raise exception 'INVALID_BUYER_NAME' using errcode = 'P0001';
  end if;
  if p_buyer_email is null or p_buyer_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'INVALID_BUYER_EMAIL' using errcode = 'P0001';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART' using errcode = 'P0001';
  end if;
  if p_payment_ref is null or char_length(p_payment_ref) < 4 then
    raise exception 'INVALID_PAYMENT' using errcode = 'P0001';
  end if;
  if p_card_last4 is not null and p_card_last4 !~ '^[0-9]{4}$' then
    raise exception 'INVALID_PAYMENT' using errcode = 'P0001';
  end if;

  -- Pass 1: lock and reserve stock. Ordered by tier id for a stable lock order.
  for v_item in
    select (elem->>'tier_id')::uuid as tier_id, sum((elem->>'quantity')::int) as quantity
    from jsonb_array_elements(p_items) as elem
    group by 1
    order by 1
  loop
    if v_item.quantity is null or v_item.quantity < 1 or v_item.quantity > 10 then
      raise exception 'INVALID_QUANTITY' using errcode = 'P0001';
    end if;

    select t.* into v_tier
    from public.ticket_tiers t
    join public.events e on e.id = t.event_id
    where t.id = v_item.tier_id and e.status = 'published'
    for update of t;

    if not found then
      raise exception 'TIER_NOT_FOUND' using errcode = 'P0001';
    end if;

    if v_tier.sold + v_item.quantity > v_tier.capacity then
      raise exception 'INSUFFICIENT_STOCK:%', v_tier.name using errcode = 'P0001';
    end if;

    update public.ticket_tiers
    set sold = sold + v_item.quantity
    where id = v_tier.id;

    v_subtotal := v_subtotal + (v_tier.price_cents * v_item.quantity);
    v_count := v_count + v_item.quantity;
  end loop;

  if v_count = 0 then
    raise exception 'EMPTY_CART' using errcode = 'P0001';
  end if;
  if v_count > 20 then
    raise exception 'ORDER_TOO_LARGE' using errcode = 'P0001';
  end if;

  v_total := v_subtotal + v_fee;
  v_order_number := 'BND-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));

  insert into public.orders (
    order_number, buyer_name, buyer_email, subtotal_cents, fee_cents, total_cents, payment_ref, card_last4
  ) values (
    v_order_number, btrim(p_buyer_name), lower(btrim(p_buyer_email)), v_subtotal, v_fee, v_total, p_payment_ref, p_card_last4
  ) returning id into v_order_id;

  -- Pass 2: snapshot line items and mint one uniquely coded ticket per seat.
  for v_item in
    select (elem->>'tier_id')::uuid as tier_id, sum((elem->>'quantity')::int) as quantity
    from jsonb_array_elements(p_items) as elem
    group by 1
    order by 1
  loop
    select t.* into v_tier from public.ticket_tiers t where t.id = v_item.tier_id;

    insert into public.order_items (
      order_id, tier_id, event_id, tier_name, event_title, unit_price_cents, quantity
    )
    select v_order_id, v_tier.id, v_tier.event_id, v_tier.name, e.title, v_tier.price_cents, v_item.quantity
    from public.events e
    where e.id = v_tier.event_id
    returning id into v_order_item_id;

    for v_i in 1..v_item.quantity loop
      v_ticket_code := 'TKT-' || upper(substr(md5(random()::text || clock_timestamp()::text || v_order_id::text || v_i::text), 1, 12));
      insert into public.tickets (order_id, order_item_id, tier_id, event_id, code, attendee_name)
      values (v_order_id, v_order_item_id, v_tier.id, v_tier.event_id, v_ticket_code, btrim(p_buyer_name));
    end loop;
  end loop;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'code', t.code,
        'tierName', oi.tier_name,
        'eventTitle', oi.event_title,
        'attendeeName', t.attendee_name
      ) order by t.code
    ),
    '[]'::jsonb
  )
  into v_tickets
  from public.tickets t
  join public.order_items oi on oi.id = t.order_item_id
  where t.order_id = v_order_id;

  return jsonb_build_object(
    'orderId', v_order_id,
    'orderNumber', v_order_number,
    'subtotalCents', v_subtotal,
    'feeCents', v_fee,
    'totalCents', v_total,
    'tickets', v_tickets
  );
end;
$$;

create or replace function public.create_order(
  p_buyer_name text,
  p_buyer_email text,
  p_items jsonb,
  p_payment_ref text,
  p_card_last4 text,
  p_mpesa_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
  v_order_id uuid;
  v_subtotal integer;
  v_fee integer := 30000;
  v_total integer;
begin
  if p_mpesa_phone is null or p_mpesa_phone !~ '^254[17][0-9]{8}$' then
    raise exception 'INVALID_PAYMENT' using errcode = 'P0001';
  end if;

  v_result := public.create_order(
    p_buyer_name,
    p_buyer_email,
    p_items,
    p_payment_ref,
    coalesce(p_card_last4, '0000')
  );
  v_order_id := (v_result->>'orderId')::uuid;
  v_subtotal := (v_result->>'subtotalCents')::integer;
  v_total := v_subtotal + v_fee;

  update public.orders
  set payment_method = 'mpesa_mock',
      payment_phone = p_mpesa_phone,
      card_last4 = null,
      fee_cents = v_fee,
      total_cents = v_total
  where id = v_order_id;

  return jsonb_set(
    jsonb_set(v_result, '{feeCents}', to_jsonb(v_fee)),
    '{totalCents}',
    to_jsonb(v_total)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Order lookup by unguessable order number. Used by the confirmation page.
-- ---------------------------------------------------------------------------
create or replace function public.get_order(p_order_number text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if p_order_number is null or char_length(btrim(p_order_number)) < 6 then
    return null;
  end if;

  select jsonb_build_object(
    'orderNumber', o.order_number,
    'buyerName', o.buyer_name,
    'buyerEmail', o.buyer_email,
    'subtotalCents', o.subtotal_cents,
    'feeCents', o.fee_cents,
    'totalCents', o.total_cents,
    'paymentMethod', o.payment_method,
    'paymentPhone', o.payment_phone,
    'cardLast4', o.card_last4,
    'createdAt', o.created_at,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'tierName', oi.tier_name,
          'eventTitle', oi.event_title,
          'eventSlug', e.slug,
          'unitPriceCents', oi.unit_price_cents,
          'quantity', oi.quantity
        ) order by oi.tier_name
      )
      from public.order_items oi
      join public.events e on e.id = oi.event_id
      where oi.order_id = o.id
    ), '[]'::jsonb),
    'tickets', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'code', t.code,
          'tierName', oi.tier_name,
          'eventTitle', oi.event_title,
          'eventSlug', e.slug,
          'attendeeName', t.attendee_name,
          'eventStartsAt', e.starts_at,
          'eventEndsAt', e.ends_at,
          'venue', e.venue,
          'city', e.city
        ) order by t.code
      )
      from public.tickets t
      join public.order_items oi on oi.id = t.order_item_id
      join public.events e on e.id = t.event_id
      where t.order_id = o.id
    ), '[]'::jsonb)
  )
  into v_result
  from public.orders o
  where o.order_number = upper(btrim(p_order_number));

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Access is mediated by the server API, which owns the database connection.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Seed catalogue: five conventions with realistic tier mixes, including
-- sold-out and low-stock tiers so every UI state is visible on first run.
-- ---------------------------------------------------------------------------
insert into public.events (slug, title, tagline, description, venue, city, starts_at, ends_at, hero_image_url, accent, status) values
(
  'neo-tokyo-nightfall',
  'Neo Tokyo Nightfall',
  'Three nights of neon, mecha and midnight ramen.',
  'Neo Tokyo Nightfall takes over the waterfront for three days of anime premieres, mecha model battles and a midnight ramen alley. Expect a 40-booth artist alley, a cosplay runway with live judging, and an after-dark screening room running cult OVA classics until 2am. Bring a tote, a friend, and your best fit.',
  'Metro Convention Centre, Hall B',
  'Toronto',
  '2026-12-11 10:00:00-05',
  '2026-12-13 20:00:00-05',
  'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_8510f4a3-8a1c-4a78-ab70-ed0a30218430.jpg',
  'red',
  'published'
),
(
  'ink-and-thunder-expo',
  'Ink & Thunder Expo',
  'Small press comics, big noise.',
  'A two-day expo built around independent comics. 120 tables of small-press publishers, a live drawing gauntlet, and a print room where every panel is for sale. Panels run every hour on the hour: inking, lettering, pitching, and the annual 24-hour comic challenge results.',
  'Pier 42 Pavilion',
  'Seattle',
  '2027-01-22 10:00:00-08',
  '2027-01-24 18:00:00-08',
  'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_aa448d90-cd6e-4906-9f2d-bcc8e88a86b4.jpg',
  'blue',
  'published'
),
(
  'sakura-circuit',
  'Sakura Circuit',
  'A spring festival for anime, idols and quiet tea.',
  'Sakura Circuit pairs a full idol stage schedule with a quieter craft hall: tea ceremony demos, kimono styling, and a shoujo manga reading room stocked with 2,000 volumes. The outdoor lantern market opens at dusk and runs until the last train.',
  'Hall of Blossoms',
  'Vancouver',
  '2027-03-05 10:00:00-08',
  '2027-03-07 19:00:00-08',
  'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_091d126c-7dae-421e-9903-b14f26c6c98a.jpg',
  'purple',
  'published'
),
(
  'mecha-mayhem-con',
  'Mecha Mayhem Con',
  'Giant robots. Bigger brackets.',
  'The Midwest''s loudest robot weekend. A 64-team model kit tournament, a scratch-build contest judged by working prop makers, and a hangar floor where you can pilot a 1:1 cockpit simulator. Ear protection recommended for the arena finals.',
  'Ironworks Arena',
  'Chicago',
  '2027-04-16 09:00:00-05',
  '2027-04-18 18:00:00-05',
  'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_9bf2ee53-b0ff-4b2f-88e1-21d847e4c8fe.jpg',
  'yellow',
  'published'
),
(
  'panel-panic-festival',
  'Panel Panic Festival',
  'Two days of zines, panels and very loud opinions.',
  'Panel Panic is the convention for people who argue about panel layouts. A zine fair with 90 tables, a debate stage, and a risograph room where you can print your own cover on the spot. Sunday ends with the annual "worst panel ever" awards.',
  'The Paper Mill',
  'Brooklyn',
  '2027-06-04 11:00:00-04',
  '2027-06-06 19:00:00-04',
  'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_a0a15eef-4d65-4ece-8a50-59205a56162a.jpg',
  'green',
  'published'
);

insert into public.ticket_tiers (event_id, name, description, price_cents, capacity, sold, kind, sort_order)
select e.id, v.name, v.description, v.price_cents, v.capacity, v.sold, v.kind, v.sort_order
from public.events e
join (values
  ('neo-tokyo-nightfall', 'General Admission', 'Single-day entry to all halls, the artist alley and the screening room.', 4500, 900, 412, 'admission', 1),
  ('neo-tokyo-nightfall', 'Weekend Pass', 'All three days, priority entry lane, and a printed programme.', 11000, 450, 388, 'admission', 2),
  ('neo-tokyo-nightfall', 'VIP Ronin', 'Three-day access, front-row runway seating, lounge with charging and coffee.', 26000, 120, 120, 'admission', 3),
  ('neo-tokyo-nightfall', 'Artist Alley Add-on', 'Reserved early-entry hour for the alley. Requires an admission ticket.', 3000, 200, 96, 'addon', 4),
  ('ink-and-thunder-expo', 'Day Pass', 'One day of tables, panels and the print room.', 3800, 700, 233, 'admission', 1),
  ('ink-and-thunder-expo', 'Weekend Pass', 'Both days plus the Saturday night sketch jam.', 7000, 400, 371, 'admission', 2),
  ('ink-and-thunder-expo', 'VIP Inkwell', 'Both days, reserved panel seating, and a signed print from the guest of honour.', 19000, 90, 64, 'admission', 3),
  ('ink-and-thunder-expo', 'Sketchbook Add-on', 'A limited convention sketchbook and a seat in the live inking workshop.', 2500, 150, 150, 'addon', 4),
  ('sakura-circuit', 'General Admission', 'Single-day entry to the idol stage, craft hall and lantern market.', 4200, 800, 118, 'admission', 1),
  ('sakura-circuit', '3-Day Pass', 'Full weekend access with a reserved lantern-market entry slot.', 9500, 380, 202, 'admission', 2),
  ('sakura-circuit', 'VIP Hanami', 'Three days, front block idol seating, and the tea ceremony with the guest troupe.', 24000, 100, 41, 'admission', 3),
  ('sakura-circuit', 'Tea Ceremony Add-on', 'A 45-minute guided ceremony in the quiet hall. Limited seats.', 3500, 120, 12, 'addon', 4),
  ('mecha-mayhem-con', 'General Admission', 'Single-day hangar floor, tournament brackets and vendor hall.', 5000, 1000, 640, 'admission', 1),
  ('mecha-mayhem-con', 'Weekend Pass', 'All three days including the arena finals.', 12000, 500, 455, 'admission', 2),
  ('mecha-mayhem-con', 'VIP Pilot', 'Three days, cockpit simulator priority, and a reserved arena seat.', 30000, 80, 80, 'admission', 3),
  ('mecha-mayhem-con', 'Model Kit Workshop', 'A guided 3-hour build session with a kit included. No experience needed.', 4500, 160, 158, 'addon', 4),
  ('panel-panic-festival', 'Single Day', 'One day of the zine fair, debate stage and risograph room.', 3500, 600, 87, 'admission', 1),
  ('panel-panic-festival', 'Weekend Pass', 'Both days plus the Sunday awards show.', 6500, 300, 64, 'admission', 2),
  ('panel-panic-festival', 'VIP Panelist', 'Both days, reserved front row at every panel, and a risograph print pack.', 17500, 60, 21, 'admission', 3),
  ('panel-panic-festival', 'Zine Fair Add-on', 'Early-entry hour for the zine fair and a tote.', 2000, 200, 33, 'addon', 4)
) as v(slug, name, description, price_cents, capacity, sold, kind, sort_order)
  on v.slug = e.slug;
