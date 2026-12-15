// src/lib/tg-app/auth.ts
// Вхід у мини-застосунок CRM у Telegram (/tg): перевірка initData і списку менеджерів.
//
// Як це працює: Telegram відкриває /tg і дає сторінці рядок initData (хто відкрив, коли),
// підписаний токеном нашого бота. Сторінка шле його в кожному запиті до /api/tg/*
// (заголовок Authorization: tma <initData>), а сервер перевіряє підпис — підробити його без
// TELEGRAM_BOT_TOKEN неможливо. Паролів і cookie немає: доступ = відкрив з Telegram + є в списку.
//
// Хто менеджер:
//  • власник — TELEGRAM_CHAT_ID, якщо це особистий чат (додатне число = id людини);
//  • учасники робочої групи (lib/telegram/workchat.ts): додав у групу — має доступ;
//  • додаткові люди — TELEGRAM_MANAGER_IDS у Vercel (id через кому). Свій id людина бачить
//    на екрані «Немає доступу» в застосунку і у відповідь на /start у чаті з ботом.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { isGroupMember } from "@/lib/telegram/workchat";

export type TgUser = { id: number; first_name?: string; last_name?: string; username?: string };

/** Скільки живе initData. Застосунок, відкритий довше, просить перезапуск (див. MiniApp). */
const MAX_AGE_SEC = 24 * 60 * 60;

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

/**
 * Перевірка підпису initData за документацією Telegram: data_check_string — усі поля, крім
 * hash, за алфавітом через \n; ключ — HMAC_SHA256("WebAppData", bot_token).
 *
 * Поле signature (Bot API 8.0) у різних клієнтах трактують по-різному, тож пробуємо обидва
 * варіанти — і з ним, і без. Обидва однаково надійні: підпис усе одно на токені бота.
 */
export function verifyInitData(raw: string, botToken: string, now = Date.now()): TgUser | null {
  if (!raw || !botToken) return null;
  const params = new URLSearchParams(raw);
  const hash = params.get("hash");
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;

  const secret = hmac("WebAppData", botToken);
  const expected = Buffer.from(hash, "hex");
  const check = (skip: Set<string>) => {
    const pairs = [...params.entries()].filter(([k]) => !skip.has(k)).map(([k, v]) => `${k}=${v}`);
    pairs.sort();
    const got = hmac(secret, pairs.join("\n"));
    return got.length === expected.length && timingSafeEqual(got, expected);
  };
  if (!check(new Set(["hash"])) && !check(new Set(["hash", "signature"]))) return null;

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || now / 1000 - authDate > MAX_AGE_SEC) return null;

  try {
    const user = JSON.parse(params.get("user") ?? "null") as TgUser | null;
    return user && Number.isSafeInteger(user.id) ? user : null;
  } catch {
    return null;
  }
}

/** id людей, яким відкрито CRM у Telegram. */
export function managerIds(): Set<string> {
  const ids = new Set<string>();
  const chat = (process.env.TELEGRAM_CHAT_ID ?? "").trim();
  if (/^\d+$/.test(chat)) ids.add(chat);
  for (const s of (process.env.TELEGRAM_MANAGER_IDS ?? "").split(/[\s,;]+/)) {
    if (/^\d+$/.test(s)) ids.add(s);
  }
  return ids;
}

export async function isManager(userId: number | string): Promise<boolean> {
  if (managerIds().has(String(userId))) return true;
  return isGroupMember(userId);
}

/** «Імʼя Прізвище (Telegram)» — так само підписуються зміни з кнопок у чаті. */
export function tgActor(u: TgUser): string {
  const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || String(u.id);
  return `${name} (Telegram)`;
}

export type TgAuth =
  | { ok: true; user: TgUser; by: string }
  | { ok: false; status: 401 | 403 | 503; error: string; userId?: number };

/** Перевірка запиту до /api/tg/*: підпис, термін, доступ. */
export async function authTgRequest(request: NextRequest): Promise<TgAuth> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, status: 503, error: "bot-not-configured" };
  const header = request.headers.get("authorization") ?? "";
  const raw = header.startsWith("tma ") ? header.slice(4) : "";
  const user = verifyInitData(raw, token);
  if (!user) return { ok: false, status: 401, error: "bad-init-data" };
  if (!(await isManager(user.id)))
    return { ok: false, status: 403, error: "not-manager", userId: user.id };
  return { ok: true, user, by: tgActor(user) };
}
