create table public.organizer_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  password_hash text,
  role text not null default 'staff' check (role in ('admin', 'staff')),
  status text not null default 'invited' check (status in ('invited', 'active', 'deactivated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'invited' and password_hash is null)
    or (status in ('active', 'deactivated') and password_hash is not null))
);

create index organizer_users_status_role_idx on public.organizer_users(status, role);

create table public.organizer_sessions (
  token_hash text primary key,
  user_id uuid not null references public.organizer_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index organizer_sessions_user_id_idx on public.organizer_sessions(user_id);
create index organizer_sessions_expires_at_idx on public.organizer_sessions(expires_at);

create table public.organizer_invites (
  token_hash text primary key,
  user_id uuid not null references public.organizer_users(id) on delete cascade,
  invited_by uuid references public.organizer_users(id) on delete set null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create unique index organizer_invites_user_id_idx on public.organizer_invites(user_id);
create index organizer_invites_expires_at_idx on public.organizer_invites(expires_at);
