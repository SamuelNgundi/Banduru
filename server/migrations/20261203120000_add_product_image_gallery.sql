alter table public.products
  add column image_urls text[] not null default '{}';

update public.products
set image_urls = array[image_url]
where image_url <> '';
