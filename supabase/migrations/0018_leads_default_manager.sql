-- =====================================================
-- TTMAX — Відповідальний за нову заявку за замовчуванням
-- Migration: 0018_leads_default_manager
-- =====================================================
-- Нові заявки й замовлення одразу закріплюються за Артемом (рішення власника 28.12.2026);
-- змінити — у картці клієнта в Telegram. Імена — як у src/lib/crm/managers.ts.
alter table public.leads alter column assigned_to set default 'Артем';
update public.leads set assigned_to = 'Артем' where assigned_to is null;
