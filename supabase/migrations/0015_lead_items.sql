-- =====================================================
-- TTMAX — Склад заявки: товари, кількість і ціна
-- Migration: 0015_lead_items
-- =====================================================
-- Чек заявки рахується з її товарів, а менеджер може дописати ще товар, який клієнт замовив
-- у розмові. Для копії замовлення склад — у order_items (його й правимо), тут — для заявок
-- (швидке замовлення, кошик «в 1 клік», консультація).
-- Формат: [{ id, slug, name, qty, price }] — price за одиницю, грн; slug null — свій рядок.
-- null — склад ще не правили, береться з форми (attribution.product / cart_items).
-- Пише лише сервер (service_role: форма на сайті, мини-застосунок, бот); адмінка читає.

alter table public.leads add column if not exists items jsonb;

alter table public.leads drop constraint if exists leads_items_array;
alter table public.leads add constraint leads_items_array
  check (items is null or (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 30));
