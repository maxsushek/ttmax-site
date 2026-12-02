-- =====================================================
-- TTMAX — Промокоди
-- Migration: 0012_promo_codes
-- =====================================================
-- Рішення власника 02.12.2026: знижка у відсотках на товари в кошику, КРІМ уже знижених
-- (готові ракетки з −10 % і акційні з закресленою ціною, src/data/catalog/promos.ts) — знижки
-- не сумуються. Безкоштовна доставка рахується від суми ДО знижки. Коди веде власник у /admin/promo.
--
-- ⚠️ НАВІЩО (02.12.2026): з 27.11 на банері партнера fntu-rating.com.ua написано «ПРОМОКОД TTMAX —
-- ЗНИЖКА 5%», а ввести код на сайті було ніде. Коди лише в БД, не в коді: репозиторій публічний,
-- а коди бувають персональні (тренерові, клубу).

create table if not exists public.promo_codes (
  -- Лише латиниця й цифри у верхньому регістрі: сервер нормалізує введене (lib/promo/code.ts).
  code        text primary key check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
  percent     smallint not null check (percent between 1 and 50),
  active      boolean not null default true,
  -- Строк дії (необов'язковий): starts_at — з якого моменту, ends_at — до якого (не включно).
  starts_at   timestamptz,
  ends_at     timestamptz,
  -- Для себе: звідки код (банер, партнер, тренер). Покупець не бачить.
  note        text check (note is null or char_length(note) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint promo_codes_period_check check (starts_at is null or ends_at is null or ends_at > starts_at)
);

create or replace function public.touch_promo_codes_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists on_promo_codes_update on public.promo_codes;
create trigger on_promo_codes_update
  before update on public.promo_codes
  for each row execute function public.touch_promo_codes_updated_at();

-- RLS без жодної policy: читає й пише лише сервер service-role ключем (/api/promo, /api/orders,
-- /api/admin/promo після перевірки адміна). Anon-ключем із браузера коди не перебрати.
alter table public.promo_codes enable row level security;

-- Замовлення: код, відсоток на момент замовлення (власник може змінити його пізніше) і сума знижки.
-- total_uah = subtotal_uah − discount_uah + shipping_uah.
alter table public.orders
  add column if not exists promo_code    text,
  add column if not exists promo_percent smallint,
  add column if not exists discount_uah  numeric(10,2) not null default 0;

create index if not exists orders_promo_code_idx
  on public.orders (promo_code)
  where promo_code is not null;

-- Код з банера fntu-rating.com.ua.
insert into public.promo_codes (code, percent, note)
values ('TTMAX', 5, 'Банер на fntu-rating.com.ua (з 27.11.2026)')
on conflict (code) do nothing;
