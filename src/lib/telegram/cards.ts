// src/lib/telegram/cards.ts
// Картки заявок і замовлень у Telegram — ОДИН стиль для всіх трьох типів:
// 🆕 замовлення з кошика, ⚡ швидке замовлення з картки товару, 📩 консультація.
//
// Картка збирається з БАЗИ (а не з даних запиту), тому нове сповіщення, /status і
// перемальовування після зміни статусу виглядають однаково. Статус — рядком у тексті
// («📌 Статус: …, хто, коли»), під повідомленням — лише кнопки вибору.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, LeadStatus, OrderStatus } from "@/lib/supabase/types";
import {
  CHANNEL_CODE,
  CHANNEL_LABEL,
  MAX_ATTEMPTS,
  OUTCOME_CODE,
  outcomeLabel,
  touchSummary,
  type TouchLite,
} from "@/lib/crm/cadence";
import type { NextAction, TouchChannel, TouchOutcome } from "@/lib/supabase/types";
import {
  LEAD_STATUS,
  ORDER_STATUS,
  leadExits,
  leadLabel,
  orderFlow,
  orderLabel,
  orderSteps,
  type OrderFlow,
} from "@/lib/crm/status";
import { getProductBySlug, getMinPrice } from "@/data/catalog";
import { applyOverrides, getOverrides } from "@/lib/catalog/overrides";
import { productPageUrl, slugFromProductId } from "@/lib/catalog/product-url";
import { readItems } from "@/lib/crm/items";
import { siteConfig } from "@/config/site";
import { getMediaMap, pickPrimary } from "@/lib/media/get";
import { cldUrl } from "@/lib/cloudinary/url";
import {
  botChatId,
  kyivTime,
  tg,
  tgEsc,
  tgEscAttr,
  type InlineButton,
  type InlineKeyboard,
} from "./bot";
import { markupForChat, workChatId } from "./workchat";

type Sb = SupabaseClient<Database>;

/* ---------------- Дрібниці форматування ---------------- */

/** 12500 → «12 500 грн» (без Intl/ICU). */
const uah = (n: number) =>
  `${Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ")} грн`;

const link = (url: string | null | undefined, text: string) =>
  url ? `<a href="${tgEscAttr(url)}">${tgEsc(text)}</a>` : tgEsc(text);

/** +380990470907 — Telegram сам робить номер «натисни й подзвони». */
export function phone(raw: string): string {
  const d = raw.replace(/\D/g, "");
  const nine = d.length >= 9 ? d.slice(-9) : null;
  return nine ? `+380${nine}` : raw;
}

const LANG: Record<string, string> = { uk: "🇺🇦 UA", ua: "🇺🇦 UA", ru: "🇷🇺 RU" };

export const DELIVERY: Record<string, string> = {
  np: "Нова Пошта",
  ukrposhta: "Укрпошта",
  pickup: "Самовивіз",
};
export const PAYMENT: Record<string, string> = {
  cod: "Накладений платіж",
  prepay: "Передоплата",
  card: "Картка онлайн",
  apple: "Apple Pay",
  cash: "Готівка",
};

/** Спосіб оплати для людини: при самовивозі «накладений платіж» — це оплата на місці. */
export function paymentLabel(method: string, delivery: string): string {
  if (delivery === "pickup" && (method === "cod" || method === "cash")) return "Оплата на місці";
  return PAYMENT[method] ?? method;
}

/** google.com.ua → Google, chatgpt.com → ChatGPT; невідоме — як є. */
function sourceName(host: string): string {
  const h = host.toLowerCase();
  const known: [RegExp, string][] = [
    [/(^|\.)google\./, "Google"],
    [/chatgpt\.com|openai\.com/, "ChatGPT"],
    [/perplexity/, "Perplexity"],
    [/instagram/, "Instagram"],
    [/facebook|fb\.com/, "Facebook"],
    [/(^|\.)t\.me$|telegram/, "Telegram"],
    [/bing\./, "Bing"],
    [/youtube/, "YouTube"],
    [/tiktok/, "TikTok"],
    [/viber/, "Viber"],
  ];
  return known.find(([re]) => re.test(h))?.[1] ?? host;
}

/** Як оформлювати текст: HTML для чату, простий текст для мини-застосунку (/tg). */
type Fmt = { link: (url: string, text: string) => string; esc: (s: string) => string };
const HTML_FMT: Fmt = { link, esc: tgEsc };
const PLAIN_FMT: Fmt = { link: (_url, text) => text, esc: (s) => s };

/** Сторінка входу + джерело (utm, рекламний клік або сайт-реферер) — одним рядком. */
function describeTouch(
  t: {
    landing: string | null;
    utm: string | null;
    medium: string | null;
    gclid: string | null;
    fbclid: string | null;
    referrer: string | null;
  },
  f: Fmt = HTML_FMT,
): string | null {
  const parts: string[] = [];
  if (t.landing) {
    try {
      const u = new URL(t.landing, siteConfig.url);
      const path = decodeURIComponent(u.pathname).replace(/\/$/, "") || "/";
      parts.push(
        f.link(`${siteConfig.url}${u.pathname}`, path.length > 48 ? `${path.slice(0, 47)}…` : path),
      );
    } catch {
      /* битий URL — пропускаємо */
    }
  }
  if (t.utm) parts.push(f.esc(t.medium ? `${sourceName(t.utm)} / ${t.medium}` : sourceName(t.utm)));
  else if (t.gclid) parts.push("Google Ads");
  else if (t.fbclid) parts.push("Facebook / Instagram");
  else {
    let host: string | null = null;
    try {
      host = t.referrer ? new URL(t.referrer).hostname.replace(/^www\./, "") : null;
    } catch {
      /* ігноруємо */
    }
    if (host && !host.endsWith("ttmax.com.ua")) parts.push(f.esc(sourceName(host)));
    else if (!host) parts.push("прямий захід");
  }
  return parts.length ? parts.join(" · ") : null;
}

/**
 * «Звідки клієнт»: поточний візит + перший візит браузера (якщо відрізняється).
 *
 * ⚠️ НАВІЩО два рядки: перший візит (landing_page, utm_*) сайт пам'ятає назавжди. 28.10.2026
 * заявка зі статті блогу прийшла з «qr-code / visit-card», бо колись із цього телефона
 * сканували QR — менеджер бачив хибне джерело. Тепер головний рядок — поточний візит
 * (visit_*, attribution.ts), а перший — під ним, лише якщо він інший. Старі заявки без
 * visit_* показуються як раніше.
 */
function originLine(
  attr: Record<string, unknown> | null | undefined,
  f: Fmt = HTML_FMT,
): string | null {
  if (!attr) return null;
  // Замовлення, внесене вручну (продаж наживо знайомим, спецціна) — без сторінки входу й джерела.
  if (attr.channel === "offline") return "🤝 Продаж наживо (внесено вручну)";
  const str = (k: string) =>
    typeof attr[k] === "string" && (attr[k] as string).trim() ? (attr[k] as string).trim() : null;
  const first = describeTouch(
    {
      landing: str("landing_page"),
      utm: str("utm_source"),
      medium: str("utm_medium"),
      gclid: str("gclid"),
      fbclid: str("fbclid"),
      referrer: str("referrer"),
    },
    f,
  );
  if (!str("visit_landing")) return first ? `📍 ${first}` : null;
  const visit = describeTouch(
    {
      landing: str("visit_landing"),
      utm: str("visit_utm_source"),
      medium: str("visit_utm_medium"),
      gclid: str("visit_gclid"),
      fbclid: str("visit_fbclid"),
      referrer: str("visit_referrer"),
    },
    f,
  );
  const L: string[] = [];
  if (visit) L.push(`📍 ${visit}`);
  if (first && first !== visit) L.push(`🕐 Перший візит: ${first}`);
  return L.length ? L.join("\n") : null;
}

/** «Звідки клієнт» простим текстом — для мини-застосунку CRM (/tg). Рядки, як у картці в чаті. */
export function originText(attr: Record<string, unknown> | null | undefined): string[] {
  return originLine(attr, PLAIN_FMT)?.split("\n") ?? [];
}

type Last = { by: string | null; at: string } | null;

function statusLine(icon: string, label: string, last: Last): string {
  // «Імʼя (Telegram)» → «Імʼя»; «mail@x.com (CRM)» → «mail».
  const by =
    last?.by && last.by !== "system"
      ? last.by.replace(/\s*\((Telegram|CRM)\)$/, "").replace(/@.*$/, "")
      : null;
  return `📌 <b>Статус: ${icon} ${label}</b>${last ? ` · ${by ? `${tgEsc(by)}, ` : ""}${kyivTime(last.at)}` : ""}`;
}

/* ---------------- Кнопки ---------------- */

/** «⭐ Посилання на відгук» — лише коли відгуки ввімкнені й є що оцінювати. */
const reviewRow = (ref: string | null): InlineButton[][] =>
  process.env.REVIEWS_SECRET && ref
    ? [[{ text: "⭐ Посилання на відгук", callback_data: `inv:${ref}` }]]
    : [];

/**
 * «📱 Картка клієнта» — відкриває мини-застосунок CRM (/tg) одразу на цій заявці.
 *
 * ⚠️ Лише з https-адресою сайту, а web_app — лише в ОСОБИСТОМУ чаті: кнопки web_app Telegram
 * не приймає в групах і з http — і тоді відхилив би ВСЕ повідомлення, тобто картка заявки просто
 * не прийшла б. Тому send/redraw для групи замінюють її посиланням на бота (markupForChat у
 * lib/telegram/workchat.ts).
 */
export function appUrl(leadId?: string | null): string | null {
  if (!siteConfig.url.startsWith("https://")) return null;
  return `${siteConfig.url}/tg${leadId ? `?lead=${leadId}` : ""}`;
}

const appRow = (leadId: string | null): InlineButton[][] => {
  const url = leadId ? appUrl(leadId) : null;
  return url ? [[{ text: "📱 Картка клієнта", web_app: { url } }]] : [];
};

/**
 * Кнопка «CRM» біля поля вводу в робочому чаті — зʼявляється сама, без команди /crm:
 * ставимо її разом із новою карткою й після натискання кнопки статусу в чаті.
 *
 * Прапорець — щоб не смикати Telegram на кожну картку: досить одного разу на запуск
 * функції Vercel (setChatMenuButton ідемпотентний, повтор нічого не ламає). Лише для
 * особистого робочого чату — з тієї ж причини, що й appRow вище.
 */
let crmMenuReady = false;
export async function ensureCrmMenuButton(): Promise<void> {
  if (crmMenuReady) return;
  const chat = botChatId();
  const url = appUrl();
  if (!chat || !/^\d+$/.test(chat) || !url) return;
  const ok = await tg<boolean>("setChatMenuButton", {
    chat_id: Number(chat),
    menu_button: { type: "web_app", text: "CRM", web_app: { url } },
  });
  if (ok) crmMenuReady = true;
}

/**
 * Кнопки під заявкою: етапи шляху + виходи, свої для поточного етапу (lib/crm/status.ts,
 * leadExits). Вихід відкриває вибір причини (leadReasonsKeyboard) — без причини не закриваємо.
 */
export function leadKeyboard(
  id: string,
  status: LeadStatus,
  reviewRef: string | null,
  inProgressAt: string | null = null,
): InlineKeyboard {
  const b = (s: LeadStatus): InlineButton => ({
    text: `${status === s ? "● " : ""}${LEAD_STATUS[s].icon} ${LEAD_STATUS[s].label}`,
    callback_data: `ls:${LEAD_STATUS[s].code}:${id}`,
  });
  const from = LEAD_STATUS[status].code;
  const exits = leadExits(status).map(
    (e): InlineButton => ({
      text: `${LEAD_STATUS[e.status].icon} ${e.label}`,
      callback_data: `lx:${from}${LEAD_STATUS[e.status].code}:${id}`,
    }),
  );
  // Закрита заявка: показуємо, чим закрита; відкрити знову — кнопкою етапу вище.
  const closed: InlineButton[] =
    status === "lost" || status === "unqualified"
      ? [
          {
            text: `● ${LEAD_STATUS[status].icon} ${leadLabel(status, inProgressAt)}`,
            callback_data: "noop",
          },
        ]
      : [];
  return {
    inline_keyboard: [
      [b("new"), b("contacted"), b("qualified")],
      [b("in_progress"), b("won")],
      ...touchRow(id, status),
      ...(exits.length ? [exits] : []),
      ...(closed.length ? [closed] : []),
      ...appRow(id),
      ...reviewRow(reviewRef),
    ],
  };
}

/** Рядки про контакти й наступний крок у картці заявки. */
function contactLines(l: LeadFull, touches: TouchLite[]): string[] {
  const L: string[] = [];
  const { attempts, last, total } = touchSummary(touches);
  if (last) {
    const what = `${outcomeLabel(last.channel, last.outcome).toLowerCase()}${last.channel === "call" ? "" : ` (${CHANNEL_LABEL[last.channel]})`}`;
    const head =
      attempts > 0 && l.status === "new"
        ? `Спроба ${attempts} з ${MAX_ATTEMPTS}`
        : `Контактів: ${total}`;
    L.push(`☎️ ${head} · ${what}, ${kyivTime(last.at)}`);
  }
  if (l.next_action && l.next_action_at) {
    const when = kyivTime(l.next_action_at);
    const note = l.next_action_note ? ` — ${tgEsc(l.next_action_note)}` : "";
    L.push(
      l.next_action === "postpone"
        ? `⏸ Відкладено до ${when}${note}`
        : `⏭ Далі: ${l.next_action === "call" ? "подзвонити" : "написати"} ${when}${note}`,
    );
  }
  return L;
}

/** Кнопки журналу під відкритою заявкою: «Поговорили», «Не взяв», «Написав» (→ месенджер). */
function touchRow(id: string, status: LeadStatus): InlineButton[][] {
  if (status === "won" || status === "lost" || status === "unqualified") return [];
  return [
    [
      {
        text: "✅ Поговорили",
        callback_data: `lt:${OUTCOME_CODE.talked}${CHANNEL_CODE.call}:${id}`,
      },
      {
        text: "📵 Не взяв",
        callback_data: `lt:${OUTCOME_CODE.no_answer}${CHANNEL_CODE.call}:${id}`,
      },
      { text: "💬 Написав", callback_data: `lw:${OUTCOME_CODE.sent}:${id}` },
    ],
  ];
}

/** Де написали / де відповів клієнт: «lt:<результат><канал>:<id>». */
export function touchChannelsKeyboard(id: string, outcome: "sent" | "replied"): InlineKeyboard {
  const ch = (c: TouchChannel): InlineButton => ({
    text: CHANNEL_LABEL[c],
    callback_data: `lt:${OUTCOME_CODE[outcome]}${CHANNEL_CODE[c]}:${id}`,
  });
  return {
    inline_keyboard: [
      [ch("viber"), ch("whatsapp")],
      [ch("telegram"), ch("sms")],
      ...(outcome === "sent"
        ? [[{ text: "↩️ Клієнт відповів", callback_data: `lw:${OUTCOME_CODE.replied}:${id}` }]]
        : []),
      [{ text: "← Назад", callback_data: `lb:${id}` }],
    ],
  };
}

/** Вибір причини закриття: «lr:<звідки><куди><№>:<id>», «← Назад» повертає звичайні кнопки. */
export function leadReasonsKeyboard(
  id: string,
  from: LeadStatus,
  to: LeadStatus,
): InlineKeyboard | null {
  const exit = leadExits(from).find((e) => e.status === to);
  if (!exit) return null;
  const code = `${LEAD_STATUS[from].code}${LEAD_STATUS[to].code}`;
  return {
    inline_keyboard: [
      ...exit.reasons.map((r, i): InlineButton[] => [
        { text: r, callback_data: `lr:${code}${i}:${id}` },
      ]),
      [{ text: "← Назад", callback_data: `lb:${id}` }],
    ],
  };
}

export function orderKeyboard(
  id: string,
  status: OrderStatus,
  orderNumber: string,
  leadId: string | null,
  flow: OrderFlow,
): InlineKeyboard {
  const b = (s: OrderStatus): InlineButton => ({
    text: `${status === s ? "● " : ""}${ORDER_STATUS[s].icon} ${orderLabel(s, flow)}`,
    callback_data: `os:${ORDER_STATUS[s].code}:${id}`,
  });
  // Лише етапи свого шляху: при накладеному платежі кнопки «Оплачено» немає (див. orderSteps).
  const { path, exits } = orderSteps(flow, status);
  const cut = path.length <= 3 ? path.length : Math.ceil(path.length / 2);
  const rows = [path.slice(0, cut), path.slice(cut), exits].filter((r) => r.length > 0);
  return {
    inline_keyboard: [...rows.map((r) => r.map(b)), ...appRow(leadId), ...reviewRow(orderNumber)],
  };
}

/* ---------------- Дані ---------------- */

const toLast = (r: { changed_by: string | null; created_at: string } | null): Last =>
  r ? { by: r.changed_by, at: r.created_at } : null;

async function lastLeadEvent(sb: Sb, leadId: string): Promise<Last> {
  const { data } = await sb
    .from("lead_events")
    .select("changed_by, created_at")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return toLast(data as { changed_by: string | null; created_at: string } | null);
}

async function lastOrderEvent(sb: Sb, orderId: string): Promise<Last> {
  const { data } = await sb
    .from("order_events")
    .select("changed_by, created_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return toLast(data as { changed_by: string | null; created_at: string } | null);
}

type OrderFull = {
  id: string;
  order_number: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  locale: string;
  delivery_method: string;
  delivery_city: string | null;
  delivery_branch: string | null;
  payment_method: string;
  subtotal_uah: number;
  shipping_uah: number;
  total_uah: number;
  /** Міграція 0012. */
  promo_code: string | null;
  promo_percent: number | null;
  discount_uah: number | null;
  comment: string | null;
  status: OrderStatus;
  attribution: Record<string, unknown> | null;
  tg_chat_id: number | null;
  tg_message_id: number | null;
  order_items:
    | { product_id: string; brand: string; model: string; qty: number; line_total_uah: number }[]
    | null;
};

type LeadFull = {
  id: string;
  lead_number: string;
  created_at: string;
  name: string;
  phone: string;
  email: string | null;
  source: string;
  locale: string;
  status: LeadStatus;
  attribution: Record<string, unknown> | null;
  value_uah: number | null;
  notes: string | null;
  in_progress_at: string | null;
  loss_reason: string | null;
  next_action: NextAction | null;
  next_action_at: string | null;
  next_action_note: string | null;
  /** Склад заявки (міграція 0015, lib/crm/items.ts). */
  items: unknown;
  tg_chat_id: number | null;
  tg_message_id: number | null;
};

// ⚠️ promo_code, promo_percent, discount_uah — колонки міграції 0012: накатити її ДО деплою,
// інакше вибірка впаде й картки замовлень перестануть приходити (подія telegram_card_failed).
const ORDER_COLS =
  "id, order_number, created_at, customer_name, customer_phone, customer_email, locale, delivery_method, delivery_city, delivery_branch, payment_method, subtotal_uah, shipping_uah, total_uah, promo_code, promo_percent, discount_uah, comment, status, attribution, tg_chat_id, tg_message_id, order_items(product_id, brand, model, qty, line_total_uah)";
// ⚠️ items — міграція 0015: накатити її ДО деплою, інакше картки заявок перестануть приходити.
const LEAD_COLS =
  "id, lead_number, created_at, name, phone, email, source, locale, status, attribution, value_uah, notes, in_progress_at, loss_reason, next_action, next_action_at, next_action_note, items, tg_chat_id, tg_message_id";

const crmUrl = (path: string) => `${siteConfig.url}/admin/leads${path}`;

/* ---------------- Тексти карток ---------------- */

export function orderText(o: OrderFull, last: Last, leadId: string | null): string {
  const L: string[] = [];
  L.push(`🆕 <b>Нове замовлення</b> · <code>${tgEsc(o.order_number)}</code>`, "");
  L.push(`👤 <b>${tgEsc(o.customer_name)}</b>`);
  if (o.customer_phone.trim()) L.push(`📞 ${tgEsc(phone(o.customer_phone))}`);
  if (o.customer_email) L.push(`✉️ ${tgEsc(o.customer_email)}`);

  L.push("", "🛒 <b>Товари</b>");
  for (const it of o.order_items ?? []) {
    const url = productPageUrl(slugFromProductId(it.product_id));
    L.push(
      `• ${link(url, `${it.brand} ${it.model}`.trim())} ×${it.qty} — ${uah(Number(it.line_total_uah))}`,
    );
  }

  const place = [o.delivery_city, o.delivery_branch]
    .map((s) => (s ?? "").trim())
    .filter(Boolean)
    .map((s) => tgEsc(s))
    .join(", ");
  L.push(
    "",
    `📦 ${DELIVERY[o.delivery_method] ?? tgEsc(o.delivery_method)}${
      o.delivery_method === "pickup"
        ? ""
        : ` — ${Number(o.shipping_uah) > 0 ? uah(Number(o.shipping_uah)) : "безкоштовно"}`
    }`,
  );
  if (place) L.push(`      ${place}`);
  L.push(`💳 ${tgEsc(paymentLabel(o.payment_method, o.delivery_method))}`);
  if (o.comment) L.push(`📝 <i>${tgEsc(o.comment)}</i>`);

  const discount = Number(o.discount_uah ?? 0);
  L.push(
    "",
    `💰 <b>Разом: ${uah(Number(o.total_uah))}</b>`,
    `      товари ${uah(Number(o.subtotal_uah))}${discount > 0 ? ` − знижка ${uah(discount)}` : ""}${Number(o.shipping_uah) > 0 ? ` + доставка ${uah(Number(o.shipping_uah))}` : ""}`,
  );
  if (o.promo_code) {
    L.push(
      `🏷 Промокод <code>${tgEsc(o.promo_code)}</code>${o.promo_percent ? ` · −${o.promo_percent} %` : ""}`,
    );
  }

  L.push("", `${LANG[o.locale] ?? tgEsc(o.locale)} · ${kyivTime(o.created_at)}`);
  const origin = originLine(o.attribution);
  if (origin) L.push(origin);
  const flow = orderFlow(o.payment_method, o.delivery_method);
  L.push("", statusLine(ORDER_STATUS[o.status].icon, orderLabel(o.status, flow), last));
  L.push(link(crmUrl(leadId ? `/${leadId}` : ""), "Відкрити в CRM →"));
  return L.join("\n");
}

export async function leadText(l: LeadFull, last: Last, extra: string[] = []): Promise<string> {
  const quick = l.source === "quick-order";
  // Заявка «в 1 клік» з кошика: склад кошика — у notes (api/leads, cartNotes), сума — у value_uah.
  const fromCart = l.source === "cart-quick-order";
  // Підбір зі статті блогу: товару немає, в attribution.product — назва статті (BlogConsult).
  const fromBlog = l.source === "blog-consult";
  const title = fromCart
    ? "🛒 <b>Замовлення в 1 клік (кошик)</b>"
    : fromBlog
      ? "🎯 <b>Підбір інвентарю (зі статті блогу)</b>"
      : quick
        ? "⚡ <b>Швидке замовлення</b>"
        : l.source === "consultation"
          ? "📩 <b>Консультація</b>"
          : "📩 <b>Заявка</b>";
  const L: string[] = [`${title} · <code>${tgEsc(l.lead_number)}</code>`, ""];

  const placeholder = /^(швидке замовлення|быстрый заказ)$/i.test(l.name.trim());
  L.push(`👤 <b>${placeholder ? "Без імені" : tgEsc(l.name)}</b>`);
  if (l.phone.trim()) L.push(`📞 ${tgEsc(phone(l.phone))}`);
  if (l.email) L.push(`✉️ ${tgEsc(l.email)}`);

  // Товар зі швидкого замовлення: посилання + актуальна ціна з каталогу (з адмінки).
  const slug = typeof l.attribution?.productSlug === "string" ? l.attribution.productSlug : null;
  const productName = typeof l.attribution?.product === "string" ? l.attribution.product : null;
  // Склад, записаний формою чи менеджером (lib/crm/items.ts): товари з кількістю й ціною.
  const items = readItems(l.items);
  if (fromBlog && productName) {
    L.push("", `📖 Стаття: ${tgEsc(productName)}`);
  }
  if (items?.length) {
    L.push("", "🛒 <b>Товари</b>");
    for (const it of items) {
      const price = it.price === null ? " — ціну уточнити" : ` — ${uah(it.price * it.qty)}`;
      L.push(`• ${link(productPageUrl(it.slug), it.name)} ×${it.qty}${price}`);
    }
  } else if (!fromBlog && (slug || productName)) {
    const p = slug ? getProductBySlug(slug) : undefined;
    let price = "";
    if (p) {
      // Ціна з адмінки (оверрайди); якщо кеш недоступний — ціна з коду, картка не падає.
      const ov = await getOverrides().catch(() => ({}));
      const ep = applyOverrides(p, ov);
      const prices = ep.variants
        .map((v) => v.price)
        .filter((n): n is number => typeof n === "number" && n > 0);
      const min = getMinPrice(ep);
      if (typeof min === "number" && min > 0) {
        price = ` — ${prices.length > 1 && Math.max(...prices) > min ? "від " : ""}${uah(min)}`;
      }
    }
    L.push(
      "",
      "🛒 <b>Товар</b>",
      `• ${link(productPageUrl(slug), productName ?? p?.name.ua ?? slug ?? "")}${price}`,
    );
  }

  if (l.value_uah && Number(l.value_uah) > 0)
    L.push("", `💰 <b>Сума угоди: ${uah(Number(l.value_uah))}</b>`);
  // Для кошика notes — це склад замовлення (до 30 позицій), тож не обрізаємо на 300 символах.
  const notesMax = fromCart ? 2000 : 300;
  if (l.notes)
    L.push(
      `📝 <i>${tgEsc(l.notes.length > notesMax ? `${l.notes.slice(0, notesMax - 1)}…` : l.notes)}</i>`,
    );

  L.push("", `${LANG[l.locale] ?? tgEsc(l.locale)} · ${kyivTime(l.created_at)}`);
  const origin = originLine(l.attribution);
  if (origin) L.push(origin);
  if (extra.length) L.push("", ...extra);
  const closedWhy =
    (l.status === "lost" || l.status === "unqualified") && l.loss_reason
      ? ` · ${tgEsc(l.loss_reason)}`
      : "";
  L.push(
    "",
    statusLine(
      LEAD_STATUS[l.status].icon,
      `${leadLabel(l.status, l.in_progress_at)}${closedWhy}`,
      last,
    ),
  );
  L.push(link(crmUrl(`/${l.id}`), "Відкрити в CRM →"));
  return L.join("\n");
}

/* ---------------- Зібрати / надіслати / перемалювати ---------------- */

type Card = {
  text: string;
  reply_markup: InlineKeyboard;
  chatId: number | null;
  messageId: number | null;
};

async function orderCard(sb: Sb, orderId: string): Promise<Card | null> {
  const { data } = await sb.from("orders").select(ORDER_COLS).eq("id", orderId).maybeSingle();
  const o = data as unknown as OrderFull | null;
  if (!o) return null;
  const [last, mirror] = await Promise.all([
    lastOrderEvent(sb, o.id),
    sb.from("leads").select("id").eq("lead_number", o.order_number).maybeSingle(),
  ]);
  const leadId = (mirror.data as { id: string } | null)?.id ?? null;
  return {
    text: orderText(o, last, leadId),
    reply_markup: orderKeyboard(
      o.id,
      o.status,
      o.order_number,
      leadId,
      orderFlow(o.payment_method, o.delivery_method),
    ),
    chatId: o.tg_chat_id,
    messageId: o.tg_message_id,
  };
}

async function leadCard(sb: Sb, leadId: string): Promise<Card | null> {
  const { data } = await sb.from("leads").select(LEAD_COLS).eq("id", leadId).maybeSingle();
  const l = data as unknown as LeadFull | null;
  if (!l) return null;
  const reviewRef =
    l.source !== "order" && typeof l.attribution?.productSlug === "string" ? l.lead_number : null;
  const { data: tt } = await sb
    .from("lead_touches")
    .select("channel, outcome, created_at")
    .eq("lead_id", l.id)
    .order("created_at", { ascending: false })
    .limit(20);
  const touches = (
    (tt ?? []) as { channel: TouchChannel; outcome: TouchOutcome; created_at: string }[]
  ).map((t) => ({
    channel: t.channel,
    outcome: t.outcome,
    at: t.created_at,
  }));
  return {
    text: await leadText(l, await lastLeadEvent(sb, l.id), contactLines(l, touches)),
    reply_markup: leadKeyboard(l.id, l.status, reviewRef, l.in_progress_at),
    chatId: l.tg_chat_id,
    messageId: l.tg_message_id,
  };
}

/* ---------------- Фото товарів над карткою ---------------- */

type PhotoItem = { slug: string; caption: string };

/**
 * URL фото для Telegram: JPG і без dpr_auto.
 * ⚠️ НЕ cldUrl як є: там f_auto, і Cloudinary може віддати WebP/AVIF — Telegram такі
 * «фото за посиланням» не завжди приймає, і весь альбом падає разом.
 */
function tgPhotoUrl(publicId: string): string {
  const url = cldUrl(publicId, { w: 800, h: 800, crop: "pad", bg: "auto" });
  return url.replace("f_auto,", "f_jpg,").replace(",dpr_auto", "");
}

/**
 * Альбом фото товарів ПЕРЕД карткою (сама картка — останнім повідомленням, з кнопками).
 *
 * НАВІЩО: менеджеру з самого тексту не видно, що саме замовили (колір, модель) — треба
 * відкривати посилання. Окремим повідомленням, а не фото в самій картці: картку потім
 * перемальовує editMessageText при зміні статусу, а підпис фото обмежений 1024 символами.
 *
 * ⚠️ Будь-яка помилка тут не повинна зупинити картку: фото — зручність, картка — головне.
 * Фото беремо головне (sort 0) за slug; комбо-ракетки без власних фото просто пропускаються.
 */
async function sendPhotos(chatId: string, items: PhotoItem[], replyTo?: number): Promise<void> {
  try {
    if (!items.length) return;
    const media = await getMediaMap();
    const seen = new Set<string>();
    const photos: { type: "photo"; media: string; caption: string }[] = [];
    for (const it of items) {
      if (!it.slug || seen.has(it.slug)) continue;
      const m = pickPrimary(media, "product", it.slug);
      const url = m ? tgPhotoUrl(m.publicId) : "";
      if (!url) continue;
      seen.add(it.slug);
      photos.push({ type: "photo", media: url, caption: it.caption.slice(0, 1000) });
    }
    if (!photos.length) return;
    const reply = replyTo ? { reply_to_message_id: replyTo } : {};
    const first = photos[0]!;
    if (photos.length === 1) {
      await tg("sendPhoto", {
        chat_id: chatId,
        photo: first.media,
        caption: first.caption,
        ...reply,
      });
    } else {
      // sendMediaGroup приймає 2–10 елементів.
      await tg("sendMediaGroup", { chat_id: chatId, media: photos.slice(0, 10), ...reply });
    }
  } catch (err) {
    console.error("[telegram] photos failed:", err instanceof Error ? err.message : err);
  }
}

async function orderPhotoItems(sb: Sb, orderId: string): Promise<PhotoItem[]> {
  const { data } = await sb
    .from("orders")
    .select("order_items(product_id, brand, model, qty)")
    .eq("id", orderId)
    .maybeSingle();
  const items = (
    data as {
      order_items: { product_id: string; brand: string; model: string; qty: number }[] | null;
    } | null
  )?.order_items;
  return (items ?? []).map((it) => ({
    slug: slugFromProductId(it.product_id),
    caption: `${it.brand} ${it.model} ×${it.qty}`,
  }));
}

async function leadPhotoItems(sb: Sb, leadId: string): Promise<PhotoItem[]> {
  const { data } = await sb
    .from("leads")
    .select("source, attribution")
    .eq("id", leadId)
    .maybeSingle();
  const l = data as { source: string; attribution: Record<string, unknown> | null } | null;
  // «1 клік» з кошика: склад у attribution.cart_items (api/leads пише його після валідації).
  if (l?.source === "cart-quick-order") {
    const raw = l.attribution?.cart_items;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((i): i is { slug: string; name: string; qty: number } => {
        const o = i as Record<string, unknown>;
        return (
          typeof o.slug === "string" && typeof o.name === "string" && typeof o.qty === "number"
        );
      })
      .map((i) => ({ slug: i.slug, caption: `${i.name} ×${i.qty}` }));
  }
  // Швидке замовлення з картки: там відомий конкретний товар (productSlug).
  const slug = l?.source === "quick-order" ? l.attribution?.productSlug : null;
  if (typeof slug !== "string" || !slug) return [];
  const name = typeof l?.attribution?.product === "string" ? l.attribution.product : slug;
  return [{ slug, caption: name }];
}

async function send(
  card: Card,
  replyTo?: number,
): Promise<{ chatId: number; messageId: number } | null> {
  const work = await workChatId();
  if (!work) return null;
  const post = async (chatId: string, reply?: number) =>
    tg<{ message_id: number; chat: { id: number } }>("sendMessage", {
      chat_id: chatId,
      text: card.text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: await markupForChat(card.reply_markup, chatId),
      ...(reply ? { reply_to_message_id: reply } : {}),
    });
  let msg = await post(work, replyTo);
  // ⚠️ НАВІЩО: бота могли прибрати з групи чи забрати права — заявка не має губитися.
  // Тоді картка йде в особистий чат власника, як до привʼязки групи.
  const owner = botChatId();
  if (!msg && owner && owner !== work) msg = await post(owner);
  // Після картки, щоб не затримувати її: кнопка «CRM» — зручність, не головне.
  if (msg) await ensureCrmMenuButton().catch(() => undefined);
  return msg ? { chatId: msg.chat.id, messageId: msg.message_id } : null;
}

/** Надіслати картку замовлення й запамʼятати повідомлення (його потім перемальовує зміна статусу). */
export async function sendOrderCard(sb: Sb, orderId: string, replyTo?: number): Promise<boolean> {
  const card = await orderCard(sb, orderId);
  const chatId = await workChatId();
  if (card && chatId) await sendPhotos(chatId, await orderPhotoItems(sb, orderId), replyTo);
  const sent = card ? await send(card, replyTo) : null;
  if (sent)
    await sb
      .from("orders")
      .update({ tg_chat_id: sent.chatId, tg_message_id: sent.messageId })
      .eq("id", orderId);
  return Boolean(sent);
}

export async function sendLeadCard(sb: Sb, leadId: string, replyTo?: number): Promise<boolean> {
  const card = await leadCard(sb, leadId);
  const chatId = await workChatId();
  if (card && chatId) await sendPhotos(chatId, await leadPhotoItems(sb, leadId), replyTo);
  const sent = card ? await send(card, replyTo) : null;
  if (sent)
    await sb
      .from("leads")
      .update({ tg_chat_id: sent.chatId, tg_message_id: sent.messageId })
      .eq("id", leadId);
  return Boolean(sent);
}

async function redraw(card: Card | null): Promise<void> {
  if (!card?.chatId || !card.messageId) return;
  await tg("editMessageText", {
    chat_id: card.chatId,
    message_id: card.messageId,
    text: card.text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: await markupForChat(card.reply_markup, card.chatId),
  });
}

export const refreshOrderCard = async (sb: Sb, orderId: string) =>
  redraw(await orderCard(sb, orderId));
export const refreshLeadCard = async (sb: Sb, leadId: string) => redraw(await leadCard(sb, leadId));

/** Картка за номером: TT-… — замовлення, Z-… — заявка. false — не знайдено або не надіслано. */
export async function sendCardByNumber(sb: Sb, num: string, replyTo?: number): Promise<boolean> {
  if (num.startsWith("TT-")) {
    const { data } = await sb.from("orders").select("id").eq("order_number", num).maybeSingle();
    return data ? sendOrderCard(sb, (data as { id: string }).id, replyTo) : false;
  }
  const { data } = await sb.from("leads").select("id").eq("lead_number", num).maybeSingle();
  return data ? sendLeadCard(sb, (data as { id: string }).id, replyTo) : false;
}
