-- =====================================================
-- TTMAX — Закупки товару (вкладка «Закупки» мини-застосунку CRM у Telegram)
-- Migration: 0017_purchases
-- =====================================================
-- Що замовили в постачальника, коли, за скільки й чи вже приїхало. Замінює вкладки
-- «Товар в пути» і «Наличие + Заказ (едет)» у таблиці власника.
-- • Ціна — за штуку у валюті закупки (₴, € чи $); rate — курс НБУ на дату замовлення,
--   price_uah = price × rate. Курс ставить сервер; якщо НБУ не відповів — дорахує пізніше.
-- • «Приїхало» — лише позначка тут: наявність на сайті (product_overrides) не змінюється
--   (рішення власника 15.12.2026: товар під конкретного клієнта не має ставати «в наявності»).
-- • lead_id — для кого веземо (необовʼязково); у картці клієнта видно, що товар їде чи приїхав.
-- Пише лише сервер (service_role: мини-застосунок); адмінка може читати.

create table if not exists public.purchases (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- Дата замовлення; null — перенесене з таблиці без дати.
  ordered_on    date,
  product_slug  text check (product_slug ~ '^[a-z0-9-]{1,120}$'),
  name          text not null check (char_length(name) between 1 and 160),
  -- Колір, товщина, розмір.
  variant       text check (char_length(variant) <= 80),
  qty           integer not null default 1 check (qty between 1 and 999),
  price         numeric(12,2) check (price >= 0 and price <= 10000000),
  currency      text not null default 'UAH' check (currency in ('UAH', 'EUR', 'USD')),
  rate          numeric(12,6) check (rate > 0),
  price_uah     numeric(12,2) check (price_uah >= 0),
  status        text not null default 'ordered' check (status in ('ordered', 'arrived')),
  arrived_on    date,
  lead_id       uuid references public.leads (id) on delete set null,
  note          text check (char_length(note) <= 500),
  created_by    text,
  -- 'sheet' — перенесено з таблиці власника.
  imported_from text,
  constraint purchases_arrived_date check ((status = 'arrived') = (arrived_on is not null))
);

create index if not exists purchases_status_idx on public.purchases (status, ordered_on desc nulls last);
create index if not exists purchases_lead_idx   on public.purchases (lead_id) where lead_id is not null;

alter table public.purchases enable row level security;
revoke all on public.purchases from anon, authenticated;
grant select on public.purchases to authenticated;

drop policy if exists "purchases_admin_select" on public.purchases;
create policy "purchases_admin_select"
on public.purchases
for select
to authenticated
using (public.is_admin());
