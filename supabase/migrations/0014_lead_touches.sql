-- =====================================================
-- TTMAX — Журнал контактів із клієнтом і «наступний крок»
-- Migration: 0014_lead_touches
-- =====================================================
-- Етап заявки (leads.status) змінюється рідко, а дзвінків і повідомлень буває кілька:
-- «не взяв» → написали у Viber → передзвонили → поговорили. Журнал зберігає кожну спробу
-- (канал і результат) — для лічильника спроб на картці й статистики (час до першого
-- контакту, дозвон, канали, у яких клієнти відповідають).
-- «Наступний крок» — що й коли робити далі (як у Pipedrive: у відкритої заявки він має бути
-- завжди); next_action = 'postpone' — клієнт «зацікавлений, але пізніше» (відкладено до дати).
-- Пише лише сервер (service_role: мини-застосунок і бот); адмінка читає.

-- 1. Журнал
create table if not exists public.lead_touches (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.leads (id) on delete cascade,
  created_at  timestamptz not null default now(),
  channel     text not null check (channel in ('call', 'whatsapp', 'viber', 'telegram', 'sms')),
  -- talked — поговорили; no_answer — не взяв; declined — скинув; unreachable — недоступний /
  -- номер не існує; callback — попросив передзвонити; sent — написали; replied — клієнт відповів
  outcome     text not null check (outcome in ('talked', 'no_answer', 'declined', 'unreachable', 'callback', 'sent', 'replied')),
  changed_by  text,
  note        text check (char_length(note) <= 500)
);

create index if not exists lead_touches_lead_idx    on public.lead_touches (lead_id, created_at desc);
create index if not exists lead_touches_created_idx on public.lead_touches (created_at desc);

alter table public.lead_touches enable row level security;
revoke all on public.lead_touches from anon, authenticated;
grant select on public.lead_touches to authenticated;

drop policy if exists "lead_touches_admin_select" on public.lead_touches;
create policy "lead_touches_admin_select"
on public.lead_touches
for select
to authenticated
using (public.is_admin());

-- 2. Наступний крок
alter table public.leads
  add column if not exists next_action_at   timestamptz,
  add column if not exists next_action      text check (next_action in ('call', 'message', 'postpone')),
  add column if not exists next_action_note text check (char_length(next_action_note) <= 300);

create index if not exists leads_next_action_at_idx on public.leads (next_action_at) where next_action_at is not null;
