// src/lib/telegram/workchat.ts
// Робочий чат бота — куди йдуть картки заявок, замовлень і відгуків — і хто має доступ до CRM.
//
// • За замовчуванням робочий чат — TELEGRAM_CHAT_ID (особистий чат власника з ботом).
// • Власник може зробити робочою ГРУПУ: додає туди бота адміністратором і пише в групі
//   /workchat. id групи лягає в site_settings (ключ telegram_work_chat) — без змін у Vercel.
//   /workchat в особистому чаті з ботом повертає все назад в особистий чат.
// • Учасник робочої групи = менеджер: бачить картки в групі й відкриває CRM (/tg) з повним
//   доступом (рішення власника 15.12.2026: «додав у групу — і він усе бачить і керує»).
//   Вийшов чи видалений із групи — доступ зникає (кеш перевірки — до 10 хв).
// • Бот має бути адміністратором групи: інакше Telegram не гарантує getChatMember для
//   інших людей, а з режимом приватності бот не бачить звичайних повідомлень (відповіді
//   на відгуки).
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { tg } from "./bot";

export const WORK_CHAT_KEY = "telegram_work_chat";

/** Особистий чат власника (TELEGRAM_CHAT_ID > 0 = id людини). */
export function ownerId(): string | null {
  const v = (process.env.TELEGRAM_CHAT_ID ?? "").trim();
  return /^\d+$/.test(v) ? v : null;
}

const db = () => {
  const sb = getSupabaseServerClient({ useServiceRole: true });
  return sb ? (sb as unknown as SupabaseClient) : null;
};

/* ---------- Привʼязана група ---------- */

// Кеш на інстанс функції: картки йдуть часто, а група змінюється раз на роки. Після /workchat
// інші інстанси підхоплять нову групу за хвилину.
const GROUP_TTL_MS = 60_000;
let groupCache: { id: string | null; at: number } | null = null;

export async function boundGroupId(): Promise<string | null> {
  if (groupCache && Date.now() - groupCache.at < GROUP_TTL_MS) return groupCache.id;
  const sb = db();
  if (!sb) return groupCache?.id ?? null;
  const { data, error } = await sb
    .from("site_settings")
    .select("value")
    .eq("key", WORK_CHAT_KEY)
    .maybeSingle();
  if (error) {
    // Збій бази — не привід губити картку: лишаємо те, що знали (або особистий чат).
    console.error("[telegram] work chat read failed:", error.message);
    return groupCache?.id ?? null;
  }
  const raw = (data as { value?: unknown } | null)?.value;
  const id = typeof raw === "string" && /^-\d+$/.test(raw) ? raw : null;
  groupCache = { id, at: Date.now() };
  return id;
}

/** Куди слати нові картки: група, якщо привʼязана, інакше особистий чат власника. */
export async function workChatId(): Promise<string | null> {
  return (await boundGroupId()) ?? (process.env.TELEGRAM_CHAT_ID?.trim() || null);
}

/** Звідки приймати кнопки й команди: особистий чат власника (старі картки) і робоча група. */
export async function isWorkChat(chatId: number | undefined): Promise<boolean> {
  if (chatId === undefined) return false;
  const id = String(chatId);
  if (id === process.env.TELEGRAM_CHAT_ID?.trim()) return true;
  return id === (await boundGroupId());
}

/** Привʼязати групу (id < 0) або повернути особистий чат (null). */
export async function setWorkGroup(chatId: number | null): Promise<boolean> {
  const sb = db();
  if (!sb) return false;
  const { error } =
    chatId === null
      ? await sb.from("site_settings").delete().eq("key", WORK_CHAT_KEY)
      : await sb
          .from("site_settings")
          .upsert(
            { key: WORK_CHAT_KEY, value: String(chatId), updated_at: new Date().toISOString() },
            { onConflict: "key" },
          );
  if (error) {
    console.error("[telegram] work chat save failed:", error.message);
    return false;
  }
  groupCache = { id: chatId === null ? null : String(chatId), at: Date.now() };
  memberCache.clear();
  return true;
}

/* ---------- Бот ---------- */

type BotMe = { id: number; username?: string; has_main_web_app?: boolean };
const ME_TTL_MS = 10 * 60_000;
let meCache: { me: BotMe; at: number } | null = null;

/**
 * getMe: імʼя бота для посилань і чи ввімкнено в BotFather головний мини-застосунок.
 * fresh — повз кеш: /crm і /workchat у групі мають одразу побачити щойно ввімкнений застосунок.
 */
export async function botMe(fresh = false): Promise<BotMe | null> {
  if (!fresh && meCache && Date.now() - meCache.at < ME_TTL_MS) return meCache.me;
  const me = await tg<BotMe>("getMe", {});
  if (me) meCache = { me, at: Date.now() };
  return me ?? meCache?.me ?? null;
}

const botIdFromToken = () => Number((process.env.TELEGRAM_BOT_TOKEN ?? "").split(":")[0]) || null;

type ChatMember = { status: string; is_member?: boolean };
const isIn = (m: ChatMember | null) =>
  Boolean(
    m &&
    (m.status === "creator" ||
      m.status === "administrator" ||
      m.status === "member" ||
      (m.status === "restricted" && m.is_member)),
  );

/** Чи бот адміністратор групи (потрібно для перевірки учасників і відповідей на відгуки). */
export async function botIsAdmin(chatId: number): Promise<boolean> {
  const botId = botIdFromToken();
  if (!botId) return false;
  const m = await tg<ChatMember>("getChatMember", { chat_id: chatId, user_id: botId });
  return m?.status === "administrator" || m?.status === "creator";
}

/* ---------- Учасники групи = менеджери ---------- */

// Мини-застосунок опитує API кожні 15–30 с — Telegram питаємо не частіше, ніж раз на 10 хв
// для «так» (видалений із групи втратить доступ щонайпізніше за 10 хв) і раз на 30 с для «ні»
// (щойно доданий у групу відкриє CRM майже одразу).
const MEMBER_YES_MS = 10 * 60_000;
const MEMBER_NO_MS = 30_000;
const memberCache = new Map<string, { ok: boolean; at: number }>();

export async function isGroupMember(userId: number | string): Promise<boolean> {
  const group = await boundGroupId();
  if (!group) return false;
  const key = `${group}:${userId}`;
  const hit = memberCache.get(key);
  if (hit && Date.now() - hit.at < (hit.ok ? MEMBER_YES_MS : MEMBER_NO_MS)) return hit.ok;
  const m = await tg<ChatMember>("getChatMember", {
    chat_id: Number(group),
    user_id: Number(userId),
  });
  const ok = isIn(m);
  if (memberCache.size > 500) memberCache.clear();
  memberCache.set(key, { ok, at: Date.now() });
  return ok;
}

/* ---------- Кнопка «📱 Картка клієнта» у групі ---------- */

/**
 * Кнопки web_app Telegram приймає лише в особистих чатах — у групі вся картка не дійшла б.
 * Тому в групі кнопка стає посиланням на бота:
 *  • якщо в BotFather увімкнено головний мини-застосунок — t.me/<бот>?startapp=lead_<id>
 *    відкриває CRM одразу на заявці (MiniApp читає start_param);
 *  • інакше t.me/<бот>?start=lead_<id> — особистий чат із ботом, який відповідає кнопкою
 *    відкриття цієї заявки (webhook, /start lead_<id>).
 */
type Btn = { text: string; callback_data?: string; url?: string; web_app?: { url: string } };
type Markup = { inline_keyboard: Btn[][] } | undefined;

/**
 * Посилання на CRM для групи: lead_<id> — одразу картка; без параметра — уся CRM
 * (start=crm → бот в особистому чаті відповідає кнопкою входу, як на /crm).
 */
export async function crmLink(lead?: string, fresh = false): Promise<string | null> {
  const me = await botMe(fresh);
  if (!me?.username) return null;
  const base = `https://t.me/${me.username}`;
  if (me.has_main_web_app) return lead ? `${base}?startapp=lead_${lead}` : `${base}?startapp`;
  return `${base}?start=${lead ? `lead_${lead}` : "crm"}`;
}

export async function markupForChat(markup: Markup, chatId: number | string): Promise<Markup> {
  if (!markup || Number(chatId) > 0) return markup;
  if (!markup.inline_keyboard.some((row) => row.some((b) => b.web_app))) return markup;
  const rows: Btn[][] = [];
  for (const row of markup.inline_keyboard) {
    const out: Btn[] = [];
    for (const b of row) {
      if (!b.web_app) {
        out.push(b);
        continue;
      }
      const lead = /[?&]lead=([0-9a-f-]{36})/.exec(b.web_app.url)?.[1];
      const url = lead ? await crmLink(lead) : null;
      if (url) out.push({ text: b.text, url });
    }
    if (out.length) rows.push(out);
  }
  return { inline_keyboard: rows };
}
