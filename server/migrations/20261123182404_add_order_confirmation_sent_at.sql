alter table public.orders add column confirmation_sent_at timestamptz;
comment on column public.orders.confirmation_sent_at is 'When the ticket confirmation email was last sent.';
