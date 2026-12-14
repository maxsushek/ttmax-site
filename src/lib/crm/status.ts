// src/lib/crm/status.ts
// Статуси заявок (CRM) і замовлень: підписи для Telegram, короткі коди для кнопок
// (callback_data ≤ 64 байти) і відповідність «замовлення ↔ його копія в CRM».
import type { LeadStatus, OrderStatus } from "@/lib/supabase/types";

/** Ті самі етапи, що в CRM (inline-status.tsx), — українською, як решта бота. */
export const LEAD_STATUS: Record<LeadStatus, { label: string; icon: string; code: string }> = {
  new: { label: "Новий", icon: "🆕", code: "n" },
  contacted: { label: "Звʼязались", icon: "📞", code: "c" },
  qualified: { label: "Цільовий", icon: "🎯", code: "q" },
  unqualified: { label: "Не наш", icon: "🚫", code: "u" },
  in_progress: { label: "Замовив", icon: "🛒", code: "i" },
  won: { label: "Викупив", icon: "✅", code: "w" },
  // Загальна назва — «Відмова»; якщо заявка вже була «Замовив», показуємо «Не викупив» (leadLabel).
  lost: { label: "Відмова", icon: "❌", code: "l" },
};

export const ORDER_STATUS: Record<OrderStatus, { label: string; icon: string; code: string }> = {
  pending: { label: "Нове", icon: "⏳", code: "p" },
  processing: { label: "В роботі", icon: "🔄", code: "r" },
  paid: { label: "Оплачено", icon: "💳", code: "y" },
  shipped: { label: "Відправлено", icon: "📦", code: "s" },
  // «Отримано», а не «Доставлено»: для пошти «доставлено» — це «прибуло у відділення»,
  // а нам важливо, що клієнт забрав (і при накладеному платежі — оплатив).
  delivered: { label: "Отримано", icon: "✅", code: "d" },
  cancelled: { label: "Скасовано", icon: "❌", code: "x" },
  refunded: { label: "Повернення", icon: "↩️", code: "f" },
};

const invert = <T extends string>(m: Record<T, { code: string }>) =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [(v as { code: string }).code, k])) as Record<string, T>;

export const LEAD_BY_CODE = invert<LeadStatus>(LEAD_STATUS);
export const ORDER_BY_CODE = invert<OrderStatus>(ORDER_STATUS);

/** Статус копії замовлення в CRM за статусом самого замовлення. */
export const ORDER_TO_LEAD: Record<OrderStatus, LeadStatus> = {
  pending: "new",
  processing: "in_progress",
  paid: "in_progress",
  shipped: "in_progress",
  delivered: "won",
  cancelled: "lost",
  refunded: "lost",
};

/**
 * Зворотний напрям — коли статус копії замовлення міняють у CRM. Повертає null, якщо
 * поточний статус замовлення вже відповідає етапу (напр. «Відправлено» і в CRM «Замовив»):
 * детальніший статус замовлення не можна затирати грубішим.
 */
export function leadToOrder(lead: LeadStatus, current: OrderStatus): OrderStatus | null {
  if (ORDER_TO_LEAD[current] === lead) return null;
  switch (lead) {
    case "new":
      return "pending";
    case "contacted":
    case "qualified":
    case "in_progress":
      return "processing";
    case "won":
      return "delivered";
    case "lost":
    case "unqualified":
      return "cancelled";
  }
}

/* ---------------- Шлях замовлення: залежить від оплати й доставки ---------------- */

/**
 * Більшість замовлень — накладений платіж: клієнт платить на пошті, коли забирає посилку.
 * Тоді окремого «Оплачено» до відправки не буває: гроші й «Отримано» — одна подія.
 * Передоплату менеджер домовляється з клієнтом телефоном і перемикає в картці
 * (онлайн-оплати на сайті поки немає — див. config/payment.ts).
 */
export const PREPAID_METHODS: readonly string[] = ["prepay", "card", "apple"];

export type OrderFlow = { prepaid: boolean; pickup: boolean };

export function orderFlow(paymentMethod: string, deliveryMethod: string): OrderFlow {
  return { prepaid: PREPAID_METHODS.includes(paymentMethod), pickup: deliveryMethod === "pickup" };
}

/** Спосіб оплати після перемикача «передоплата / при отриманні». */
export function paymentMethodFor(prepaid: boolean, deliveryMethod: string): "prepay" | "cod" | "cash" {
  if (prepaid) return "prepay";
  return deliveryMethod === "pickup" ? "cash" : "cod";
}

const ORDER_SEQ: OrderStatus[] = ["pending", "processing", "paid", "shipped", "delivered", "cancelled", "refunded"];

/**
 * Етапи замовлення:
 *  • накладений платіж — Нове → В роботі → Відправлено → Отримано;
 *  • передоплата       — Нове → В роботі → Оплачено → Відправлено → Отримано;
 *  • самовивіз         — без «Відправлено», «Отримано» = «Видано».
 * Вихід: «Скасовано» і «Повернення» (посилку не забрали / гроші повертаємо); при самовивозі
 * з оплатою на місці повертати нічого — лише «Скасовано».
 */
export function orderSteps(flow: OrderFlow, current?: OrderStatus): { path: OrderStatus[]; exits: OrderStatus[] } {
  const path: OrderStatus[] = ["pending", "processing"];
  if (flow.prepaid) path.push("paid");
  if (!flow.pickup) path.push("shipped");
  path.push("delivered");
  const exits: OrderStatus[] = flow.pickup && !flow.prepaid ? ["cancelled"] : ["cancelled", "refunded"];
  // Статус поза шляхом (напр. «Оплачено» в замовлення, яке потім перевели на накладений платіж) —
  // лишаємо на своєму місці, щоб він не зник з екрана.
  if (current && !path.includes(current) && !exits.includes(current)) {
    if (current === "cancelled" || current === "refunded") exits.push(current);
    else {
      path.push(current);
      path.sort((a, b) => ORDER_SEQ.indexOf(a) - ORDER_SEQ.indexOf(b));
    }
  }
  return { path, exits };
}

/** Підпис статусу з урахуванням шляху: при самовивозі «Отримано» — це «Видано». */
export function orderLabel(status: OrderStatus, flow: OrderFlow): string {
  if (status === "delivered" && flow.pickup) return "Видано";
  return ORDER_STATUS[status].label;
}

/* ---------------- Етапи заявки: шлях і виходи, свої на кожному етапі ---------------- */

/**
 * Шлях заявки (не замовлення з сайту — у нього свої етапи, див. orderSteps):
 * Новий → Звʼязались → Цільовий → Замовив → Викупив.
 * «Звʼязались» ставиться сам, коли в журналі контактів зʼявляється «Поговорили» або
 * «Клієнт відповів» (lib/crm/touches.ts). Назад по шляху можна завжди — щоб виправити помилку.
 */
export const LEAD_PATH: LeadStatus[] = ["new", "contacted", "qualified", "in_progress", "won"];

export type LeadExit = {
  status: "unqualified" | "lost";
  /** Назва кнопки саме на цьому етапі. */
  label: string;
  /** Причини на вибір — без причини не закриваємо (для статистики «чому втрачаємо»). */
  reasons: string[];
};

const NOT_OURS_NEW = ["Спам / тест", "Дубль заявки", "Помилка в номері", "Шукає не наш товар"];
const NOT_OURS_TALKED = ["Просто питав", "Шукає не наш товар", "Опт / перепродаж", "Дубль заявки"];
const REFUSED = ["Дорого", "Купив в іншому місці", "Передумав", "Немає в наявності", "Довга доставка"];

/**
 * Як можна закрити заявку на цьому етапі. «Не наш» — лише поки не підтвердили інтерес;
 * «Не викупив» — лише після «Замовив»; «Не вийшли на звʼязок» — лише до розмови.
 */
export function leadExits(status: LeadStatus): LeadExit[] {
  switch (status) {
    case "new":
      return [
        { status: "unqualified", label: "Не наш", reasons: NOT_OURS_NEW },
        { status: "lost", label: "Не вийшли на звʼязок", reasons: ["Не відповідає на дзвінки й повідомлення", "Номер недоступний"] },
      ];
    case "contacted":
      return [
        { status: "unqualified", label: "Не наш", reasons: NOT_OURS_TALKED },
        { status: "lost", label: "Відмова", reasons: REFUSED },
      ];
    case "qualified":
      return [{ status: "lost", label: "Відмова", reasons: REFUSED }];
    case "in_progress":
      return [{ status: "lost", label: "Не викупив", reasons: ["Не забрав посилку", "Скасував замовлення", "Повернув товар", "Не вийшли на звʼязок"] }];
    default:
      return [];
  }
}

/** Статуси, які можна поставити з поточного: будь-який етап шляху + виходи цього етапу. */
/** Готові причини для вже закритої заявки (щоб виправити причину тими ж словами, що й при закритті). */
export function closeReasons(status: LeadStatus, inProgressAt: string | null): string[] {
  const from: LeadStatus[] =
    status === "unqualified" ? ["new", "contacted"] : inProgressAt ? ["in_progress"] : ["new", "contacted"];
  const all = from.flatMap((s) => leadExits(s).filter((e) => e.status === status).flatMap((e) => e.reasons));
  return [...new Set(all)];
}

export function leadAllowed(from: LeadStatus, to: LeadStatus): boolean {
  if (from === to || LEAD_PATH.includes(to)) return true;
  return leadExits(from).some((e) => e.status === to);
}

/** Назва статусу заявки: «Відмова» після «Замовив» — це «Не викупив». */
export function leadLabel(status: LeadStatus, inProgressAt: string | null | undefined): string {
  if (status === "lost" && inProgressAt) return "Не викупив";
  return LEAD_STATUS[status].label;
}
