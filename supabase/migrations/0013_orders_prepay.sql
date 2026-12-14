-- =====================================================
-- TTMAX — Спосіб оплати «передоплата» (домовленість менеджера з клієнтом)
-- Migration: 0013_orders_prepay
-- =====================================================
-- Майже всі замовлення приходять з накладеним платежем. Якщо менеджер домовився з клієнтом
-- про передоплату, він перемикає оплату в CRM у Telegram — і в замовлення зʼявляється етап
-- «Оплачено» перед «Відправлено». На сайті передоплату не пропонуємо: чекаут перевіряє спосіб
-- оплати за config/payment.ts, а не за цим обмеженням.
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method = any (array['apple', 'cod', 'card', 'cash', 'prepay']));
