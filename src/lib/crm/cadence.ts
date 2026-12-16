// src/lib/crm/cadence.ts
// Журнал контактів і «наступний крок» — чисті функції (без бази), спільні для сервера,
// бота й мини-застосунку. Запис — lib/crm/touches.ts.
//
// Чому так: дослідження InsideSales (15 000 вхідних заявок) — дозвонитися в перші 5 хвилин
// у рази ймовірніше, ніж через 30; для вхідних заявок рекомендують до 6 спроб за кілька днів,
// чергуючи дзвінки й повідомлення. Типова помилка — здатися після 1–3 спроб.
import type { NextAction, TouchChannel, TouchOutcome } from "@/lib/supabase/types";

export type { NextAction, TouchChannel, TouchOutcome };

export const CHANNEL_LABEL: Record<TouchChannel, string> = {
  call: "Дзвінок",
  whatsapp: "WhatsApp",
  viber: "Viber",
  telegram: "Telegram",
  sms: "SMS",
};

export const OUTCOME_LABEL: Record<TouchOutcome, string> = {
  talked: "Поговорили",
  no_answer: "Не взяв",
  declined: "Скинув",
  unreachable: "Недоступний",
  callback: "Просив передзвонити",
  sent: "Написали",
  replied: "Клієнт відповів",
};

/**
 * «Недоступний» у месенджері = номера там немає (клієнта в цьому месенджері не знайти).
 * Окремого значення в базі немає: lead_touches.outcome = 'unreachable' з каналом месенджера.
 */
export function noMessenger(t: { channel: TouchChannel; outcome: TouchOutcome }): boolean {
  return t.channel !== "call" && t.outcome === "unreachable";
}

/** Підпис результату з урахуванням каналу (поруч зазвичай стоїть назва каналу). */
export function outcomeLabel(channel: TouchChannel, outcome: TouchOutcome): string {
  return noMessenger({ channel, outcome }) ? "Номера немає" : OUTCOME_LABEL[outcome];
}

/** Результати, після яких ми точно на звʼязку: етап «Новий» → «Звʼязались» сам. */
export const CONNECTED: readonly TouchOutcome[] = ["talked", "replied", "callback"];

/** Спроби без відповіді — рахуємо до першої розмови. */
export const FAILED: readonly TouchOutcome[] = ["no_answer", "declined", "unreachable", "sent"];

/** Скільки спроб даємо, перш ніж запропонувати «Не вийшли на звʼязок». */
export const MAX_ATTEMPTS = 6;

export type TouchLite = { channel: TouchChannel; outcome: TouchOutcome; at: string };

/**
 * Спроби після останньої розмови (для «Спроба 3 з 6» на картці).
 * «Номера немає в месенджері» — не спроба: клієнту нічого не надійшло.
 */
export function attemptsSinceContact(touches: TouchLite[]): number {
  let n = 0;
  for (const t of [...touches].sort((a, b) => b.at.localeCompare(a.at))) {
    if (noMessenger(t)) continue;
    if (CONNECTED.includes(t.outcome)) break;
    if (FAILED.includes(t.outcome)) n += 1;
  }
  return n;
}

/* ---------------- Час за Києвом ---------------- */

/** Зсув Києва від UTC у хвилинах на дату (з урахуванням літнього часу). */
function kyivOffsetMin(d: Date): number {
  const s = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Kyiv",
    timeZoneName: "shortOffset",
  })
    .formatToParts(d)
    .find((p) => p.type === "timeZoneName")?.value; // "GMT+2"
  const m = /GMT([+-]\d+)(?::(\d+))?/.exec(s ?? "");
  return m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] ?? 0) : 120;
}

/** Момент «через days днів о hh:mm за Києвом». */
export function kyivAt(now: number, days: number, hh: number, mm = 0): number {
  const off = kyivOffsetMin(new Date(now));
  const local = new Date(now + off * 60_000); // «київський» час у полях UTC
  const t =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, hh, mm) -
    off * 60_000;
  return t;
}

/** Година за Києвом зараз. */
export function kyivHour(now: number): number {
  return new Date(now + kyivOffsetMin(new Date(now)) * 60_000).getUTCHours();
}

/** Робочий час: дзвонимо 9:00–20:00; що пізніше — переносимо на ранок. */
function workHours(t: number): number {
  const h = kyivHour(t);
  if (h >= 20) return kyivAt(t, 1, 10);
  if (h < 9) return kyivAt(t, 0, 10);
  return t;
}

export type NextStep = { kind: NextAction; at: number };

/**
 * Що робити далі після запису в журналі. Ритм для вхідної заявки, якої ще не дозвонились:
 * 1 → передзвонити за годину (і одразу написати в месенджер); 2 → увечері; 3 → завтра зранку;
 * 4 → завтра ввечері; 5 → через 2 дні; 6+ → пропонуємо закрити «Не вийшли на звʼязок».
 */
export function suggestNext(outcome: TouchOutcome, attempts: number, now: number): NextStep | null {
  if (outcome === "talked" || outcome === "replied")
    return { kind: "call", at: kyivAt(now, 1, 11) };
  if (outcome === "callback") return { kind: "call", at: workHours(now + 60 * 60_000) };
  if (attempts >= MAX_ATTEMPTS) return null;
  switch (attempts) {
    case 0:
    case 1:
      return { kind: "call", at: workHours(now + 60 * 60_000) };
    case 2:
      return { kind: "call", at: kyivHour(now) < 18 ? kyivAt(now, 0, 18, 30) : kyivAt(now, 1, 10) };
    case 3:
      return { kind: "call", at: kyivAt(now, 1, 10) };
    case 4:
      return { kind: "call", at: kyivAt(now, 1, 18) };
    default:
      return { kind: "call", at: kyivAt(now, 2, 11) };
  }
}

/** Швидкі варіанти часу для наступного кроку / «Передзвонити». */
export function quickTimes(now: number): { label: string; at: number }[] {
  const evening =
    kyivHour(now) < 18 ? [{ label: "Сьогодні ввечері", at: kyivAt(now, 0, 18, 30) }] : [];
  // Пізно ввечері «через годину» = завтра зранку — не дублюємо варіант.
  const inHour = now + 60 * 60_000;
  const hour = workHours(inHour) === inHour ? [{ label: "Через годину", at: inHour }] : [];
  return [
    ...hour,
    ...evening,
    { label: "Завтра зранку", at: kyivAt(now, 1, 10) },
    { label: "Через 3 дні", at: kyivAt(now, 3, 11) },
  ];
}

/** Варіанти «Відкласти» — клієнт зацікавлений, але пізніше. */
export function postponeTimes(now: number): { label: string; at: number }[] {
  return [
    { label: "Тиждень", at: kyivAt(now, 7, 11) },
    { label: "2 тижні", at: kyivAt(now, 14, 11) },
    { label: "Місяць", at: kyivAt(now, 30, 11) },
    { label: "3 місяці", at: kyivAt(now, 91, 11) },
  ];
}

/**
 * Перше повідомлення клієнту мовою сайту, з якого прийшла заявка (WhatsApp і SMS — підставляється,
 * Viber/Telegram — копіюється, бо вони не приймають текст у посиланні).
 */
export function greeting(
  name: string,
  o: { what: string | null; order: string | null; ru: boolean },
): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  const real = first && !/^(швидке|быстрый|без)$/i.test(first);
  if (o.ru) {
    const hi = real ? `Здравствуйте, ${first}!` : "Здравствуйте!";
    if (o.order)
      return `${hi} Это TT-MAX, спасибо за заказ ${o.order}. Удобно сейчас уточнить детали? Могу ответить и здесь.`;
    const about = o.what ? `вы оставили заявку на ${o.what}` : "вы оставили заявку на сайте";
    return `${hi} Это TT-MAX — ${about}. Удобно сейчас поговорить? Могу ответить и здесь.`;
  }
  const hi = real ? `Добрий день, ${first}!` : "Добрий день!";
  if (o.order)
    return `${hi} Це TT-MAX, дякуємо за замовлення ${o.order}. Зручно зараз уточнити деталі? Можу відповісти й тут.`;
  const about = o.what ? `ви залишили заявку на ${o.what}` : "ви залишили заявку на сайті";
  return `${hi} Це TT-MAX — ${about}. Зручно зараз поговорити? Можу відповісти й тут.`;
}

/* ---------------- Короткі коди для кнопок бота (callback_data ≤ 64 байти) ---------------- */

export const OUTCOME_CODE: Record<TouchOutcome, string> = {
  talked: "t",
  no_answer: "n",
  declined: "d",
  unreachable: "u",
  callback: "c",
  sent: "s",
  replied: "r",
};
export const CHANNEL_CODE: Record<TouchChannel, string> = {
  call: "c",
  whatsapp: "w",
  viber: "v",
  telegram: "g",
  sms: "s",
};

const inv = <T extends string>(m: Record<T, string>) =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k])) as Record<string, T>;
export const OUTCOME_BY_CODE = inv(OUTCOME_CODE);
export const CHANNEL_BY_CODE = inv(CHANNEL_CODE);

/** «☎️ Спроба 2 з 6 · не взяв, 14:05» — для картки в чаті й списку. */
export function touchSummary(touches: TouchLite[]): {
  attempts: number;
  last: TouchLite | null;
  total: number;
} {
  const sorted = [...touches].sort((a, b) => b.at.localeCompare(a.at));
  return { attempts: attemptsSinceContact(sorted), last: sorted[0] ?? null, total: sorted.length };
}
