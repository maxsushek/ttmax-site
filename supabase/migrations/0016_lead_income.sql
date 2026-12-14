-- =====================================================
-- TTMAX — Дохід із продажу + продажі не з сайту
-- Migration: 0016_lead_income
-- =====================================================
--
-- Вкладка «Продажі» в мини-застосунку CRM замінює таблицю власника: виручка й дохід
-- з кожного викупу в одному місці.
--  • income_uah — дохід із продажу (вводить власник, як «Доход» у його таблиці; буває
--    відʼємним, коли продали в мінус). Лише в базі: на сайт і в аналітику не потрапляє.
--  • Продажі не з сайту (Instagram, телефон, особисто) — рядки leads з source = 'manual'
--    і статусом 'won'; канал — attribution.channel. Окремої колонки не треба: source — текст.

alter table public.leads add column if not exists income_uah numeric(10,2);

alter table public.leads drop constraint if exists leads_income_range;
alter table public.leads add constraint leads_income_range
  check (income_uah is null or income_uah between -1000000 and 1000000);

-- Список продажів: викуплені за датою викупу.
create index if not exists leads_won_at_idx on public.leads (won_at desc) where status = 'won';
