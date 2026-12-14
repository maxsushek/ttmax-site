// src/lib/tg-app/types.ts
// Дані, якими обмінюються /api/tg/* і екрани мини-застосунку CRM (components/tg-app).
// Лише типи й чисті константи — файл імпортує і сервер, і клієнт.
import type {
  LeadStatus,
  NextAction,
  OrderStatus,
  TouchChannel,
  TouchOutcome,
} from "@/lib/supabase/types";
import type { GoChannel } from "./go";
import type { OrderFlow } from "@/lib/crm/status";

export type { LeadStatus, OrderStatus, OrderFlow, NextAction, TouchChannel, TouchOutcome };

/** Запис журналу контактів (дзвінок чи повідомлення). */
export type TgTouch = {
  at: string;
  channel: TouchChannel;
  outcome: TouchOutcome;
  by: string | null;
  note: string | null;
};

/** Наступний крок; postpone — «зацікавлений, але пізніше» (відкладено до дати). */
export type TgNext = { kind: NextAction; at: string; note: string | null } | null;

/** Рядок списку заявок. */
export type TgLeadItem = {
  id: string;
  number: string;
  createdAt: string;
  wonAt: string | null;
  /** Була «Замовив» — тоді «Відмова» показуємо як «Не викупив». */
  inProgressAt: string | null;
  /** Спроби без відповіді після останньої розмови (для «Спроба 2 з 6»). */
  attempts: number;
  lastTouch: { channel: TouchChannel; outcome: TouchOutcome; at: string } | null;
  next: TgNext;
  /** Підписане https-посилання на дзвінок (lib/tg-app/go.ts): tel: у Telegram напряму не працює. */
  callUrl: string | null;
  name: string;
  phone: string;
  source: string;
  status: LeadStatus;
  value: number | null;
  /** Що хоче клієнт: товар швидкого замовлення, перша позиція кошика / замовлення, стаття. */
  what: string | null;
  /** Ще позицій, крім what. */
  more: number;
  /** Назви решти позицій — лише для пошуку («Корбел» у другому рядку замовлення). */
  rest: string | null;
  /** flow — передоплата / самовивіз: від них залежать етапи й підписи (lib/crm/status.ts, orderSteps). */
  order: { status: OrderStatus; total: number; flow: OrderFlow } | null;
};

export type TgLeadsResponse = { items: TgLeadItem[]; me: { name: string } };

/**
 * Позиція заявки чи замовлення. key — id для правки (leads.items / order_items); null — не правиться.
 * price — за одиницю, total — за рядок; null — ціни немає (менеджер уточнює).
 */
export type TgLine = {
  key: string | null;
  slug: string | null;
  name: string;
  qty: number;
  price: number | null;
  total: number | null;
  url: string | null;
  photo: string | null;
};

/** Товар каталогу в пошуку «Додати товар» (/api/tg/products). */
export type TgProduct = {
  slug: string;
  name: string;
  price: number | null;
  inStock: boolean;
  onOrder: boolean;
  photo: string | null;
};

export type TgEvent = {
  at: string;
  kind: "lead" | "order";
  from: string | null;
  to: string;
  by: string | null;
};

export type TgLeadDetail = {
  lead: {
    id: string;
    number: string;
    createdAt: string;
    name: string;
    phone: string;
    email: string | null;
    source: string;
    locale: string;
    status: LeadStatus;
    inProgressAt: string | null;
    touches: TgTouch[];
    next: TgNext;
    value: number | null;
    notes: string | null;
    qualificationReason: string | null;
    lossReason: string | null;
    /** Склад заявки: товар швидкого замовлення, кошик «1 клік» або додане менеджером. */
    lines: TgLine[];
    /** Чек рахується з товарів (є позиції з ціною) — тоді суму руками не вписують. */
    valueFromLines: boolean;
    /** Стаття блогу, з якої прийшов запит на підбір. */
    article: string | null;
    origin: string[];
  };
  order: {
    id: string;
    number: string;
    status: OrderStatus;
    lines: TgLine[];
    subtotal: number;
    shipping: number;
    discount: number;
    total: number;
    promoCode: string | null;
    promoPercent: number | null;
    delivery: string;
    deliveryMethod: string;
    place: string | null;
    payment: string;
    flow: OrderFlow;
    comment: string | null;
  } | null;
  events: TgEvent[];
  /** Дзвінок і месенджери через наш сайт (lib/tg-app/go.ts); null — бот не налаштований. */
  go: Record<GoChannel, string> | null;
  crmUrl: string;
};

/** Одна зміна за запит — так простіше відкотити на екрані, якщо не вдалося. */
export type TgPatch =
  | { op: "status"; status: LeadStatus }
  | { op: "orderStatus"; status: OrderStatus }
  | { op: "payment"; prepaid: boolean }
  | { op: "close"; status: "lost" | "unqualified"; reason: string }
  /** next не передали — сервер поставить наступний крок за ритмом спроб; null — без кроку. */
  | {
      op: "touch";
      channel: TouchChannel;
      outcome: TouchOutcome;
      note?: string;
      next?: { kind: NextAction; at: string; note?: string | null } | null;
    }
  | { op: "next"; kind: NextAction | null; at: string | null; note?: string | null }
  | { op: "notes"; value: string }
  | { op: "value"; value: number | null }
  | { op: "reason"; kind: "qualification" | "loss"; value: string }
  | { op: "addItem"; slug: string | null; name: string; qty: number; price: number | null }
  | { op: "updateItem"; key: string; qty: number; price: number | null }
  | { op: "removeItem"; key: string };

export type TgError = { error: string; userId?: number };
