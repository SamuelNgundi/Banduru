alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders
  add constraint orders_status_check check (status in ('paid', 'refunded', 'unverified'));
alter table public.orders alter column status set default 'unverified';

update public.orders
set status = 'unverified'
where payment_method in ('mpesa_mock', 'card_mock') and status = 'paid';

update public.events e
set status = 'draft'
where e.slug = any(array[
  'neo-tokyo-nightfall',
  'ink-and-thunder-expo',
  'sakura-circuit',
  'mecha-mayhem-con',
  'panel-panic-festival',
  'cosplay-creator-weekend',
  'artist-alley-preview-night'
])
and (
  exists (select 1 from public.order_items oi where oi.event_id = e.id)
  or exists (select 1 from public.tickets t where t.event_id = e.id)
);

delete from public.events e
where e.slug = any(array[
  'neo-tokyo-nightfall',
  'ink-and-thunder-expo',
  'sakura-circuit',
  'mecha-mayhem-con',
  'panel-panic-festival',
  'cosplay-creator-weekend',
  'artist-alley-preview-night'
])
and not exists (select 1 from public.order_items oi where oi.event_id = e.id)
and not exists (select 1 from public.tickets t where t.event_id = e.id);
