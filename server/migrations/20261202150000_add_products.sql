create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null check (category in ('comics', 'merch', 'accessories')),
  description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  image_url text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_public_catalogue_idx on public.products(status, category, name);

create trigger products_touch_updated_at
before update on public.products
for each row execute function public.touch_updated_at();
