create table public.customer_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  password_hash text not null,
  email_verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.customer_sessions (
  token_hash text primary key,
  account_id uuid not null references public.customer_accounts(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index customer_sessions_account_id_idx on public.customer_sessions(account_id);
create index customer_sessions_expires_at_idx on public.customer_sessions(expires_at);

create table public.account_tokens (
  token_hash text primary key,
  account_id uuid not null references public.customer_accounts(id) on delete cascade,
  purpose text not null check (purpose in ('verify_email', 'reset_password')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index account_tokens_account_purpose_idx on public.account_tokens(account_id, purpose);

alter table public.orders
  add column user_id uuid references public.customer_accounts(id) on delete set null;

create index orders_user_created_at_idx on public.orders(user_id, created_at desc);

create table public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  account_id uuid not null references public.customer_accounts(id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 1000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'completed')),
  admin_note text,
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index refund_requests_status_requested_at_idx
  on public.refund_requests(status, requested_at desc);

create or replace function public.create_order(
  p_buyer_name text,
  p_buyer_email text,
  p_items jsonb,
  p_payment_ref text,
  p_card_last4 text,
  p_mpesa_phone text,
  p_account_id uuid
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
  if p_account_id is null or not exists (
    select 1 from public.customer_accounts
    where id = p_account_id and email_verified_at is not null
  ) then
    raise exception 'ACCOUNT_REQUIRED' using errcode = 'P0001';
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
  set user_id = p_account_id,
      payment_method = 'mpesa_mock',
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
