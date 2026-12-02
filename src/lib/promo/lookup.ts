// src/lib/promo/lookup.ts
// Пошук промокоду в БД (service role; RLS без policy — anon-ключем таблицю не прочитати).
// Без кешу: власник може вимкнути код в адмінці будь-якої миті, а запит — одна коротка таблиця
// і лише тоді, коли покупець натискає «Застосувати» або оформлює замовлення з кодом.
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isPromoCodeFormat, type PromoRejectReason } from "./code";

export type PromoLookup =
  | { ok: true; code: string; percent: number }
  | { ok: false; reason: Exclude<PromoRejectReason, "no_eligible"> };

/** `code` — уже нормалізований (normalizePromoCode). */
export async function lookupPromo(code: string, now: Date = new Date()): Promise<PromoLookup> {
  if (!isPromoCodeFormat(code)) return { ok: false, reason: "format" };

  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return { ok: false, reason: "unavailable" };

  const { data, error } = await sb
    .from("promo_codes")
    .select("code, percent, active, starts_at, ends_at")
    .eq("code", code)
    .maybeSingle();
  if (error) {
    console.error("[promo] lookup error:", error.message, error.code);
    return { ok: false, reason: "unavailable" };
  }

  // Вимкнений і ще не початий — так само «немає»: не підказуємо, що такий код існує.
  if (!data || !data.active) return { ok: false, reason: "invalid" };
  if (data.starts_at && Date.parse(data.starts_at) > now.getTime()) {
    return { ok: false, reason: "invalid" };
  }
  if (data.ends_at && Date.parse(data.ends_at) <= now.getTime()) {
    return { ok: false, reason: "expired" };
  }
  return { ok: true, code: data.code, percent: data.percent };
}
