create table if not exists public.site_settings (
  id smallint primary key default 1 check (id = 1),
  countdown_target_at timestamptz
);

insert into public.site_settings (id, countdown_target_at)
values (1, null)
on conflict (id) do nothing;
