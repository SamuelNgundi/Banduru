alter table public.events
  add column image_urls text[] not null default '{}';

update public.events
set image_urls = array[hero_image_url]
where hero_image_url <> '';
