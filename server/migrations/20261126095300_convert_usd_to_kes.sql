alter table public.orders
  add column if not exists payment_method text not null default 'card_mock'
    check (payment_method in ('mpesa_mock', 'card_mock')),
  add column if not exists payment_phone text;

alter table public.orders alter column card_last4 drop not null;

update public.ticket_tiers
set price_cents = round(price_cents * 1.3)::integer * 100;

update public.order_items
set unit_price_cents = round(unit_price_cents * 1.3)::integer * 100;

with converted_totals as (
  select o.id,
         coalesce(sum(oi.unit_price_cents::bigint * oi.quantity), 0)::integer as subtotal_cents,
         case when o.fee_cents > 0 then 30000 else 0 end as fee_cents
  from public.orders o
  left join public.order_items oi on oi.order_id = o.id
  group by o.id, o.fee_cents
)
update public.orders o
set subtotal_cents = converted_totals.subtotal_cents,
    fee_cents = converted_totals.fee_cents,
    total_cents = converted_totals.subtotal_cents + converted_totals.fee_cents
from converted_totals
where o.id = converted_totals.id;

alter table public.orders alter column payment_method set default 'mpesa_mock';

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
