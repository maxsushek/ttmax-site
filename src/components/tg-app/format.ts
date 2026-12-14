// src/components/tg-app/format.ts
// Підписи, кольори й форматування для мини-застосунку CRM. Назви статусів — ті самі, що на
// кнопках у чаті (lib/crm/status.ts), кольори — ті самі, що в CRM (status-control.tsx).
import { LEAD_STATUS, ORDER_STATUS } from "@/lib/crm/status";
import type { LeadStatus, OrderStatus } from "@/lib/tg-app/types";

export type StatusMeta = { label: string; icon: string; color: string; hint: string; terminal?: boolean };

export const LEAD_META: Record<LeadStatus, StatusMeta> = {
  new: { ...LEAD_STATUS.new, color: "#9AA0A6", hint: "Ще не дзвонили. Звʼяжіться якнайшвидше — так купують частіше." },
  contacted: {
    ...LEAD_STATUS.contacted,
    color: "#A29BFE",
    hint: "Дізнались рівень гри, стиль і бюджет. Товар ще не підібрали.",
  },
  qualified: {
    ...LEAD_STATUS.qualified,
    color: "#54A0FF",
    hint: "Хоче купити, погодили моделі. Готовий оформлювати замовлення.",
  },
  unqualified: {
    ...LEAD_STATUS.unqualified,
    color: "#7A7F87",
    hint: "Спам, помилились номером або шукають те, чого в нас немає.",
  },
  in_progress: {
    ...LEAD_STATUS.in_progress,
    color: "#FFA502",
    hint: "Дав дані для доставки. Уточніть оплату й запишіть у нотатки.",
  },
  won: {
    ...LEAD_STATUS.won,
    color: "#2ED573",
    hint: "Отримав товар, оплата пройшла. Фінальний статус: іде у виручку й рекламу.",
    terminal: true,
  },
  lost: {
    ...LEAD_STATUS.lost,
    color: "#FF6B81",
    hint: "Відмовився, не забрав посилку, не додзвонились. Вкажіть причину.",
    terminal: true,
  },
};

/** Порядок кнопок — як іде робота: новий → звʼязались → цільовий → замовив → результат. */
export const LEAD_FLOW: LeadStatus[] = ["new", "contacted", "qualified", "in_progress", "won", "lost", "unqualified"];

export const ORDER_META: Record<OrderStatus, StatusMeta> = {
  pending: { ...ORDER_STATUS.pending, color: "#9AA0A6", hint: "Нове замовлення. Подзвоніть і підтвердіть склад, доставку й оплату." },
  processing: { ...ORDER_STATUS.processing, color: "#A29BFE", hint: "Підтвердили з клієнтом, збираємо замовлення." },
  paid: { ...ORDER_STATUS.paid, color: "#54A0FF", hint: "Оплату отримано — можна відправляти." },
  shipped: { ...ORDER_STATUS.shipped, color: "#FFA502", hint: "Посилка в дорозі. Чекаємо, поки клієнт забере." },
  delivered: { ...ORDER_STATUS.delivered, color: "#2ED573", hint: "Клієнт отримав і оплатив. Фінальний статус.", terminal: true },
  cancelled: { ...ORDER_STATUS.cancelled, color: "#FF6B81", hint: "Замовлення скасовано. Вкажіть причину.", terminal: true },
  refunded: { ...ORDER_STATUS.refunded, color: "#FF6B81", hint: "Клієнт повернув товар. Вкажіть причину.", terminal: true },
};

export const ORDER_FLOW: OrderStatus[] = ["pending", "processing", "paid", "shipped", "delivered", "cancelled", "refunded"];

export const SOURCE_META: Record<string, { icon: string; label: string }> = {
  order: { icon: "🛒", label: "Замовлення" },
  "quick-order": { icon: "⚡", label: "Швидке замовлення" },
  "cart-quick-order": { icon: "🛒", label: "1 клік з кошика" },
  consultation: { icon: "📩", label: "Консультація" },
  "blog-consult": { icon: "🎯", label: "Підбір зі статті" },
};

export const sourceMeta = (s: string) => SOURCE_META[s] ?? { icon: "📩", label: "Заявка" };

/** Вкладки списку: що робити зараз → що в роботі → закриті. */
export type Tab = "new" | "work" | "done" | "all";
export const TAB_OF: Record<LeadStatus, Exclude<Tab, "all">> = {
  new: "new",
  contacted: "work",
  qualified: "work",
  in_progress: "work",
  won: "done",
  lost: "done",
  unqualified: "done",
};

/** 12500 → «12 500 грн». */
export const uah = (n: number) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} грн`;

export const digitsOnly = (s: string) => s.replace(/\D/g, "");

/** +380671234567 або null, якщо номера немає. */
export function e164(raw: string): string | null {
  const d = digitsOnly(raw);
  return d.length >= 9 ? `+380${d.slice(-9)}` : null;
}

/** «+380 67 123 45 67». */
export function prettyPhone(raw: string): string {
  const p = e164(raw);
  if (!p) return raw;
  const d = p.slice(4);
  return `+380 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7)}`;
}

const kyivParts = (d: Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: g("day"), month: g("month"), year: g("year"), time: `${g("hour")}:${g("minute")}` };
};

/** «14.12, 10:32» за Києвом. */
export function kyivDateTime(iso: string): string {
  const p = kyivParts(new Date(iso));
  return `${p.day}.${p.month}, ${p.time}`;
}

/** «щойно», «12 хв тому», «3 год тому», «вчора, 18:20», «09.12, 11:05». */
export function ago(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return "щойно";
  if (s < 3600) return `${Math.floor(s / 60)} хв тому`;
  const a = kyivParts(new Date(t));
  const b = kyivParts(new Date(now));
  const sameDay = a.day === b.day && a.month === b.month && a.year === b.year;
  if (sameDay) return `${Math.floor(s / 3600)} год тому`;
  const y = kyivParts(new Date(now - 86_400_000));
  if (a.day === y.day && a.month === y.month && a.year === y.year) return `вчора, ${a.time}`;
  return `${a.day}.${a.month}, ${a.time}`;
}

/** Скільки нова заявка чекає на дзвінок — і наскільки це погано. */
export function waiting(iso: string, now = Date.now()): { text: string; tone: "ok" | "warn" | "bad" } {
  const min = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  const text = min < 60 ? `${min} хв` : min < 60 * 48 ? `${Math.floor(min / 60)} год` : `${Math.floor(min / 1440)} дн`;
  return { text, tone: min < 15 ? "ok" : min < 120 ? "warn" : "bad" };
}

/** «Імʼя (Telegram)» → { who: «Імʼя», via: «Telegram» }; e-mail з CRM → частина до @. */
export function actor(by: string | null): { who: string | null; via: string | null } {
  if (!by || by === "system") return { who: null, via: null };
  const m = /^(.*?)\s*\((Telegram|CRM)\)$/.exec(by);
  const who = (m?.[1] ?? by).replace(/@.*$/, "");
  return { who: who || null, via: m?.[2] ?? null };
}

/** Імʼя-заглушка зі швидкого замовлення («Швидке замовлення» замість імені). */
export const displayName = (name: string) =>
  /^(швидке замовлення|быстрый заказ)$/i.test(name.trim()) || !name.trim() ? "Без імені" : name;
