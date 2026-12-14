// src/lib/tg-app/go.ts — підписані посилання «подзвонити / написати» для мини-застосунку.
//
// ⚠️ НАВІЩО: усередині Telegram посилання tel:, viber://, whatsapp:// часто не відкриваються
// (WebView їх ігнорує), а WebApp.openLink приймає лише https. Тому мини-застосунок відкриває
// https-посилання на наш сайт (/tg/go/…), а сервер одразу перекидає (302) на tel: / viber: /
// whatsapp: / sms: — це вже робить браузер телефону, і він уміє відкривати застосунки.
// Номер клієнта не йде в URL (а отже й у логи): у посиланні лише id заявки й підпис.
import { createHmac, timingSafeEqual } from "node:crypto";
import { siteConfig } from "@/config/site";

export type GoChannel = "call" | "whatsapp" | "viber" | "sms";
export const GO_CHANNELS: readonly GoChannel[] = ["call", "whatsapp", "viber", "sms"];

/** Посилання живе добу: список оновлюється кожні 30 с, картка — 15 с, тож завжди свіже. */
const TTL_SEC = 24 * 3600;

function key(): Buffer | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  return token ? createHmac("sha256", "tg-go").update(token).digest() : null;
}

const sign = (k: Buffer, id: string, ch: GoChannel, exp: number) =>
  createHmac("sha256", k).update(`${id}:${ch}:${exp}`).digest("base64url").slice(0, 32);

export function goUrl(leadId: string, channel: GoChannel, now = Date.now()): string | null {
  const k = key();
  if (!k) return null;
  const exp = Math.floor(now / 1000) + TTL_SEC;
  return `${siteConfig.url}/tg/go/${leadId}/${channel}?e=${exp}&s=${sign(k, leadId, channel, exp)}`;
}

export function goLinks(leadId: string): Record<GoChannel, string> | null {
  const now = Date.now();
  const out = {} as Record<GoChannel, string>;
  for (const ch of GO_CHANNELS) {
    const u = goUrl(leadId, ch, now);
    if (!u) return null;
    out[ch] = u;
  }
  return out;
}

export function verifyGo(
  leadId: string,
  channel: GoChannel,
  e: string | null,
  s: string | null,
): boolean {
  const k = key();
  const exp = Number(e);
  if (!k || !s || !Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const want = Buffer.from(sign(k, leadId, channel, exp));
  const got = Buffer.from(s);
  return want.length === got.length && timingSafeEqual(want, got);
}
