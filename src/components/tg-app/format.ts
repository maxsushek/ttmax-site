// src/components/tg-app/format.ts
// Підписи, кольори й форматування для мини-застосунку CRM. Назви статусів — ті самі, що на
// кнопках у чаті (lib/crm/status.ts); кольори — палітра візитки TT-MAX: рожевий = «треба діяти».
import { LEAD_STATUS, ORDER_STATUS, leadLabel, orderLabel } from "@/lib/crm/status";
import type { LeadStatus, OrderFlow, OrderStatus } from "@/lib/tg-app/types";

export const PINK = "#F2277E";

export type StatusMeta = {
  label: string;
  color: string;
  hint: string;
  next?: string;
  terminal?: boolean;
};

export const LEAD_META: Record<LeadStatus, StatusMeta> = {
  new: {
    label: LEAD_STATUS.new.label,
    color: PINK,
    hint: "Ще не дзвонили. Чим швидше дзвінок, тим частіше купують.",
  },
  contacted: {
    label: LEAD_STATUS.contacted.label,
    color: "#B69CFF",
    hint: "Дізнались рівень гри, стиль і бюджет. Товар ще не підібрали.",
  },
  qualified: {
    label: LEAD_STATUS.qualified.label,
    color: "#6FB6FF",
    hint: "Хоче купити, погодили моделі. Готовий оформлювати замовлення.",
  },
  in_progress: {
    label: LEAD_STATUS.in_progress.label,
    color: "#FFB547",
    hint: "Дав дані для доставки. Уточніть оплату й запишіть у нотатки.",
  },
  won: {
    label: LEAD_STATUS.won.label,
    color: "#3DDC97",
    hint: "Отримав товар, оплата пройшла. Сума йде у виручку й звіти реклами.",
    terminal: true,
  },
  lost: {
    label: LEAD_STATUS.lost.label,
    color: "#FF6B6B",
    hint: "Клієнт відмовився або не вийшли на звʼязок. Причина — нижче.",
    terminal: true,
  },
  unqualified: {
    label: LEAD_STATUS.unqualified.label,
    color: "#6B6B73",
    hint: "Спам, помилились номером або шукають те, чого в нас немає.",
    terminal: true,
  },
};

/** Шлях угоди (шкала етапів) і два можливі «виходи» з нього. */
/** Етап заявки для показу: «Відмова» після «Замовив» — «Не викупив» (як у боті й CRM). */
export function leadMeta(status: LeadStatus, inProgressAt: string | null): StatusMeta {
  const base = LEAD_META[status];
  if (status !== "lost" || !inProgressAt) return base;
  return {
    ...base,
    label: leadLabel(status, inProgressAt),
    hint: "Замовив, але не забрав або скасував.",
  };
}

export const ORDER_META: Record<OrderStatus, StatusMeta> = {
  pending: {
    label: ORDER_STATUS.pending.label,
    color: PINK,
    hint: "Подзвоніть і підтвердіть склад, доставку й оплату.",
  },
  processing: {
    label: ORDER_STATUS.processing.label,
    color: "#B69CFF",
    hint: "Підтвердили з клієнтом, збираємо замовлення.",
  },
  paid: {
    label: ORDER_STATUS.paid.label,
    color: "#6FB6FF",
    hint: "Оплату отримано — можна відправляти.",
  },
  shipped: {
    label: ORDER_STATUS.shipped.label,
    color: "#FFB547",
    hint: "Посилка в дорозі. Чекаємо, поки клієнт забере.",
  },
  delivered: {
    label: ORDER_STATUS.delivered.label,
    color: "#3DDC97",
    hint: "Клієнт отримав і оплатив. Фінальний статус.",
    terminal: true,
  },
  cancelled: {
    label: ORDER_STATUS.cancelled.label,
    color: "#FF6B6B",
    hint: "Замовлення скасовано. Вкажіть причину.",
    terminal: true,
  },
  refunded: {
    label: ORDER_STATUS.refunded.label,
    color: "#FF6B6B",
    hint: "Клієнт повернув товар. Вкажіть причину.",
    terminal: true,
  },
};

/**
 * Статус замовлення з урахуванням шляху (накладений платіж / передоплата / самовивіз):
 * підпис — спільний із ботом (orderLabel), підказка — що робити менеджеру саме в цьому випадку.
 * Етапи — orderSteps у lib/crm/status.ts.
 */
export function orderMeta(status: OrderStatus, flow: OrderFlow): StatusMeta {
  const base = ORDER_META[status];
  const label = orderLabel(status, flow);
  const cod = !flow.prepaid;
  let hint = base.hint;
  switch (status) {
    case "processing":
      hint = flow.prepaid
        ? "Надішліть клієнту реквізити й дочекайтесь оплати."
        : flow.pickup
          ? "Підтвердили. Готуємо замовлення — клієнт оплатить на місці."
          : "Підтвердили. Збираємо й відправляємо — клієнт оплатить на пошті.";
      break;
    case "paid":
      hint = flow.pickup
        ? "Оплату отримано — чекаємо клієнта в магазині."
        : "Оплату отримано — можна відправляти.";
      break;
    case "shipped":
      hint = cod
        ? "Посилка в дорозі. Клієнт оплатить на пошті, коли забере."
        : "Посилка в дорозі. Чекаємо, поки клієнт забере.";
      break;
    case "delivered":
      hint = flow.pickup
        ? "Клієнт забрав замовлення в магазині. Фінальний статус."
        : cod
          ? "Клієнт забрав посилку й оплатив на пошті. Фінальний статус."
          : "Клієнт забрав посилку. Фінальний статус.";
      break;
    case "refunded":
      hint = cod
        ? "Клієнт не забрав посилку або повернув її — вона їде назад до нас. Вкажіть причину."
        : "Повертаємо клієнту гроші за замовлення. Вкажіть причину.";
      break;
  }
  return { ...base, label, hint };
}

export type SourceKind = "order" | "quick" | "cart" | "consult" | "blog" | "manual";
export const SOURCE_META: Record<string, { kind: SourceKind; label: string }> = {
  order: { kind: "order", label: "Замовлення" },
  "quick-order": { kind: "quick", label: "Швидке замовлення" },
  "cart-quick-order": { kind: "cart", label: "1 клік з кошика" },
  consultation: { kind: "consult", label: "Консультація" },
  "blog-consult": { kind: "blog", label: "Підбір зі статті" },
  manual: { kind: "manual", label: "Продаж не з сайту" },
};

export const sourceMeta = (s: string) =>
  SOURCE_META[s] ?? { kind: "consult" as const, label: "Заявка" };

/**
 * Вкладки списку: нові → «Сьогодні» (наступний крок настав або прострочений) → в роботі → закриті.
 * «Усі» прибрали: пошук шукає по всіх заявках.
 */
export type Tab = "new" | "today" | "work" | "done";
export const TAB_OF: Record<LeadStatus, Exclude<Tab, "today">> = {
  new: "new",
  contacted: "work",
  qualified: "work",
  in_progress: "work",
  won: "done",
  lost: "done",
  unqualified: "done",
};

/** 12500 → «12 500». */
export const num = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
/** 12500 → «12 500 грн». */
export const uah = (n: number) => `${num(n)} грн`;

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

/** 1 заявка, 2 заявки, 5 заявок. */
export function plural(n: number, [one, few, many]: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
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
  return {
    day: g("day"),
    month: g("month"),
    year: g("year"),
    hour: Number(g("hour")),
    time: `${g("hour")}:${g("minute")}`,
  };
};

/** Ключ дня за Києвом: «2026-12-14». */
export function kyivDay(t: number): string {
  const p = kyivParts(new Date(t));
  return `${p.year}-${p.month}-${p.day}`;
}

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
  if (kyivDay(t) === kyivDay(now)) return `${Math.floor(s / 3600)} год тому`;
  if (kyivDay(t) === kyivDay(now - 86_400_000)) return `вчора, ${kyivParts(new Date(t)).time}`;
  return kyivDateTime(iso);
}

/** Скільки нова заявка чекає на дзвінок — і наскільки це погано. */
export function waiting(
  iso: string,
  now = Date.now(),
): { text: string; tone: "ok" | "warn" | "bad" } {
  const min = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  const text =
    min < 60
      ? `${min} хв`
      : min < 60 * 48
        ? `${Math.floor(min / 60)} год`
        : `${Math.floor(min / 1440)} дн`;
  return { text, tone: min < 15 ? "ok" : min < 120 ? "warn" : "bad" };
}

export const TONE: Record<"ok" | "warn" | "bad", string> = {
  ok: "#3DDC97",
  warn: "#FFB547",
  bad: PINK,
};

const CLOSED: LeadStatus[] = ["won", "lost", "unqualified"];

/** Кінець сьогоднішнього дня за Києвом (для вкладки «Сьогодні»). */
export function endOfKyivDay(now: number): number {
  const p = kyivParts(new Date(now));
  const passed = (p.hour * 60 + Number(p.time.slice(3))) * 60_000;
  return now - passed + 86_400_000 - 1;
}

/** Чи потрапляє заявка в «Сьогодні»: відкрита й крок на сьогодні або прострочений. */
export function dueToday(
  it: { status: LeadStatus; next: { at: string } | null },
  now: number,
): boolean {
  return (
    !CLOSED.includes(it.status) && it.next !== null && Date.parse(it.next.at) <= endOfKyivDay(now)
  );
}

/**
 * Порядок у відкритих вкладках: спершу прострочене й «на зараз», далі свіжі без кроку
 * (новіші вище — перші 5 хвилин найцінніші), далі заплановане, відкладене — в кінці.
 */
export function urgency(
  it: { status: LeadStatus; next: { kind: string; at: string } | null; createdAt: string },
  now: number,
): number {
  if (CLOSED.includes(it.status)) return 4e15 - Date.parse(it.createdAt);
  if (!it.next) return 1e15 - Date.parse(it.createdAt);
  const t = Date.parse(it.next.at);
  if (t <= now) return t;
  return (it.next.kind === "postpone" ? 3e15 : 2e15) + t;
}

const span = (min: number) =>
  min < 60
    ? `${min} хв`
    : min < 60 * 48
      ? `${Math.floor(min / 60)} год`
      : `${Math.floor(min / 1440)} дн`;

/** Коли наступний крок: «сьогодні 18:30», «завтра 10:00», «пт, 19.12 11:00». */
export function whenLabel(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  const p = kyivParts(new Date(t));
  const d = kyivDay(t);
  if (d === kyivDay(now)) return `сьогодні ${p.time}`;
  if (d === kyivDay(now + 86_400_000)) return `завтра ${p.time}`;
  if (d === kyivDay(now - 86_400_000)) return `вчора ${p.time}`;
  const wd = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", weekday: "short" }).format(
    t,
  );
  return `${wd}, ${p.day}.${p.month} ${p.time}`;
}

/** Коротко для списку: «о 18:30», «завтра 10:00», «22.12». */
export function shortWhen(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  const p = kyivParts(new Date(t));
  if (kyivDay(t) === kyivDay(now)) return `о ${p.time}`;
  if (kyivDay(t) === kyivDay(now + 86_400_000)) return `завтра ${p.time}`;
  return `${p.day}.${p.month}`;
}

/** Наскільки терміновий крок: прострочено (рожевий), скоро (бурштиновий), пізніше. */
export function dueState(
  iso: string,
  now = Date.now(),
): { late: boolean; text: string; color: string } {
  const min = Math.round((Date.parse(iso) - now) / 60000);
  if (min < 0) return { late: true, text: `прострочено ${span(-min)}`, color: PINK };
  if (min < 120)
    return { late: false, text: min < 1 ? "зараз" : `через ${span(min)}`, color: "#FFB547" };
  return { late: false, text: whenLabel(iso, now), color: "#8E8E93" };
}

/** «Доброго ранку» / «Добрий день» / «Добрий вечір» / «Доброї ночі» — за Києвом. */
export function greeting(now = Date.now()): string {
  const h = kyivParts(new Date(now)).hour;
  if (h >= 5 && h < 12) return "Доброго ранку";
  if (h >= 12 && h < 18) return "Добрий день";
  if (h >= 18 && h < 23) return "Добрий вечір";
  return "Доброї ночі";
}

/** «Імʼя (Telegram)» → { who: «Імʼя», via: «Telegram» }; e-mail з CRM → частина до @. */
export function actor(by: string | null): { who: string | null; via: string | null } {
  if (!by || by === "system") return { who: null, via: null };
  const m = /^(.*?)\s*\((Telegram|CRM)\)$/.exec(by);
  const who = (m?.[1] ?? by).replace(/@.*$/, "");
  return { who: who || null, via: m?.[2] ?? null };
}

/** Імʼя-заглушка зі швидкого замовлення («Швидке замовлення» замість імені). */
export const isPlaceholderName = (name: string) =>
  /^(швидке замовлення|быстрый заказ)$/i.test(name.trim()) || !name.trim();
export const displayName = (name: string) => (isPlaceholderName(name) ? "Без імені" : name);

/** «Олена Коваль» → «ОК»; заглушка → «·». */
export function initials(name: string): string {
  if (isPlaceholderName(name)) return "·";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "·";
}
