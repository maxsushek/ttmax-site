// src/lib/promo/code.ts
// Промокоди: спільне для оформлення (браузер) і сервера (/api/promo, /api/orders) — щоб знижка,
// яку бачить покупець, і знижка в замовленні рахувались однією функцією.
// Правила (рішення власника 02.12.2026) — у supabase/migrations/0012_promo_codes.sql.

/** Формат коду в БД: латиниця й цифри у верхньому регістрі, 3–32 знаки (CHECK у міграції 0012). */
export const PROMO_CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

/**
 * ⚠️ Кирилиця-двійник → латиниця. На українській розкладці «TTMAX» легко набрати як «ТТМАХ»
 * (Т, М, А, Х — кириличні літери): на вигляд те саме, а з кодом у БД не збігається.
 */
const CYRILLIC_TWINS: Record<string, string> = {
  А: "A",
  В: "B",
  Е: "E",
  К: "K",
  М: "M",
  Н: "H",
  О: "O",
  Р: "P",
  С: "C",
  Т: "T",
  Х: "X",
  І: "I",
  У: "Y",
};

/** Те, що ввів покупець (чи власник в адмінці), → код у форматі БД. */
export function normalizePromoCode(raw: string): string {
  return raw
    .normalize("NFKC")
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[Ѐ-ӿ]/g, (ch) => CYRILLIC_TWINS[ch] ?? ch);
}

export function isPromoCodeFormat(code: string): boolean {
  return PROMO_CODE_RE.test(code);
}

/** Знижка в гривнях: відсоток від суми позицій, на які діє код, округлений до цілої гривні. */
export function promoDiscount(eligibleSubtotal: number, percent: number): number {
  if (!(eligibleSubtotal > 0) || !(percent > 0)) return 0;
  return Math.round((eligibleSubtotal * percent) / 100);
}

/**
 * Чому код не застосовано — однаково для /api/promo і /api/orders (409).
 * format — не схоже на код; invalid — немає, вимкнений або ще не діє; expired — строк минув;
 * no_eligible — у кошику лише товари зі знижкою; unavailable — не вдалося перевірити (БД).
 */
export type PromoRejectReason = "format" | "invalid" | "expired" | "no_eligible" | "unavailable";
