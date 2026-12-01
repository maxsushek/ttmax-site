// src/lib/analytics/attribution-schema.ts
// Схема поля attribution для публічних форм (/api/leads і /api/orders).
//
// ⚠️ НАВІЩО: раніше обидва ендпоінти приймали z.record(z.string(), z.unknown()) — тобто jsonb
// БУДЬ-ЯКОГО розміру (до платформного ліміту ~4.5 МБ на запит) писався в БД без обмежень.
// Кілька сотень таких запитів вичерпують квоту Supabase, після чого перестають зберігатись
// СПРАВЖНІ замовлення. Ключі анонімні, авторизації тут немає за задумом — тому обмежуємо.
//
// ⚠️ Список має покривати ВСЕ, що реально пише getAttribution() (attribution.ts), плюс поля,
// які додають форми (product / productName / productSlug). Забути ключ = ТИХО втратити
// атрибуцію реклами: невідомі ключі відкидаються мовчки (.strip()), помилки не буде.
// Додаєш новий utm-параметр у attribution.ts — додай і сюди.
//
// Спільний модуль СВІДОМО: коли схема лежала окремо в кожному роуті, вони розходились.
import { z } from "zod";

/**
 * Рядок, обрізаний до max символів.
 *
 * ⚠️ НАВІЩО ОБРІЗАТИ, А НЕ ВІДХИЛЯТИ (01.12.2026). Було z.string().max(N): одне задовге значення
 * давало 400 «Validation failed» на ВСЮ заявку чи замовлення — людина бачила «Щось пішло не
 * так», а до CRM і Telegram нічого не доходило. Перший візит (landing_page, referrer, utm_*)
 * лежить у localStorage назавжди (attribution.ts), тож один довгий URL входу замикав для цього
 * браузера всі майбутні замовлення. Ліміт розміру БД при цьому лишається — обрізаємо.
 */
const capped = (max: number) =>
  z
    .string()
    .transform((s) => s.slice(0, max))
    .optional();

export const AttributionSchema = z
  .object({
    utm_source: capped(200),
    utm_medium: capped(200),
    utm_campaign: capped(200),
    utm_content: capped(200),
    utm_term: capped(200),
    gclid: capped(300),
    gbraid: capped(300),
    wbraid: capped(300),
    fbclid: capped(300),
    msclkid: capped(300),
    landing_page: capped(500),
    referrer: capped(500),
    captured_at: capped(40),
    product: capped(200),
    productName: capped(200),
    productSlug: capped(200),
    // Поточний візит (attribution.ts, sessionStorage) — поруч із першим візитом вище.
    visit_landing: capped(500),
    visit_referrer: capped(500),
    visit_utm_source: capped(200),
    visit_utm_medium: capped(200),
    visit_utm_campaign: capped(200),
    visit_gclid: capped(300),
    visit_fbclid: capped(300),
  })
  .strip();
