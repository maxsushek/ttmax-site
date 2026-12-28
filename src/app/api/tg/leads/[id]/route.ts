// GET   /api/tg/leads/:id — картка заявки (і замовлення, якщо це його копія в CRM).
// PATCH /api/tg/leads/:id — одна зміна: статус, статус замовлення, сума, причина, нотатки, товари.
//
// Зміни йдуть тими самими функціями, що й у CRM і кнопках у чаті:
//  • статус заявки — setLeadStatus (історія з підписом «Імʼя (Telegram)», синхронізація
//    із замовленням, перемальовування картки в чаті);
//  • статус замовлення — setOrderStatus (+ етап його копії в CRM);
//  • поля — lib/crm/lead-fields.ts (спільні з /admin/leads/[id]).
// Відповідь — свіжа картка, тож екран одразу показує те, що реально записано в базу.
import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { authTgRequest } from "@/lib/tg-app/auth";
import { leadDetail } from "@/lib/tg-app/data";
import { closeLead, setLeadStatus, setOrderPayment, setOrderStatus } from "@/lib/telegram/crm";
import { refreshLeadCard } from "@/lib/telegram/cards";
import { NEXT_NOTE_MAX, TOUCH_NOTE_MAX, addTouch, setNextAction } from "@/lib/crm/touches";
import {
  INCOME_MAX,
  NOTES_MAX,
  REASON_MAX,
  VALUE_MAX,
  saveLeadIncome,
  saveLeadManager,
  saveLeadNotes,
  saveLeadReason,
  saveLeadValue,
} from "@/lib/crm/lead-fields";
import { MANAGERS } from "@/lib/crm/managers";
import { ITEM_NAME_MAX, ITEM_PRICE_MAX, ITEM_QTY_MAX, editLeadItems } from "@/lib/crm/lead-items";
import type { TgError, TgLeadDetail } from "@/lib/tg-app/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const LEAD_STATUSES = [
  "new",
  "contacted",
  "qualified",
  "unqualified",
  "in_progress",
  "won",
  "lost",
] as const;
const ORDER_STATUSES = [
  "pending",
  "processing",
  "paid",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;

const QTY = z.number().int().min(1).max(ITEM_QTY_MAX);
const PRICE = z.number().int().min(0).max(ITEM_PRICE_MAX).nullable();
// id позиції заявки (d0 / 10 символів) або order_items.id (uuid).
const KEY = z.string().regex(/^[0-9a-z-]{1,40}$/i);

const PatchSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("status"), status: z.enum(LEAD_STATUSES) }),
  z.object({ op: z.literal("orderStatus"), status: z.enum(ORDER_STATUSES) }),
  z.object({ op: z.literal("payment"), prepaid: z.boolean() }),
  z.object({
    op: z.literal("touch"),
    channel: z.enum(["call", "whatsapp", "viber", "telegram", "sms"]),
    outcome: z.enum([
      "talked",
      "no_answer",
      "declined",
      "unreachable",
      "callback",
      "sent",
      "replied",
    ]),
    note: z.string().max(TOUCH_NOTE_MAX).optional(),
    next: z
      .object({
        kind: z.enum(["call", "message", "postpone"]),
        at: z.string().datetime(),
        note: z.string().max(NEXT_NOTE_MAX).nullable().optional(),
      })
      .nullable()
      .optional(),
  }),
  z.object({
    op: z.literal("next"),
    kind: z.enum(["call", "message", "postpone"]).nullable(),
    at: z.string().datetime().nullable(),
    note: z.string().max(NEXT_NOTE_MAX).nullable().optional(),
  }),
  z.object({
    op: z.literal("close"),
    status: z.enum(["lost", "unqualified"]),
    reason: z.string().trim().min(1).max(REASON_MAX),
  }),
  z.object({ op: z.literal("manager"), value: z.enum(MANAGERS) }),
  z.object({ op: z.literal("notes"), value: z.string().max(NOTES_MAX) }),
  z.object({ op: z.literal("value"), value: z.number().int().min(0).max(VALUE_MAX).nullable() }),
  z.object({
    op: z.literal("reason"),
    kind: z.enum(["qualification", "loss"]),
    value: z.string().max(REASON_MAX),
  }),
  z.object({
    op: z.literal("addItem"),
    slug: z
      .string()
      .regex(/^[a-z0-9-]{1,120}$/)
      .nullable(),
    name: z.string().trim().min(1).max(ITEM_NAME_MAX),
    qty: QTY,
    price: PRICE,
  }),
  z.object({ op: z.literal("updateItem"), key: KEY, qty: QTY, price: PRICE }),
  z.object({ op: z.literal("removeItem"), key: KEY }),
  z.object({
    op: z.literal("income"),
    value: z.number().int().min(-INCOME_MAX).max(INCOME_MAX).nullable(),
  }),
]);

const fail = (error: string, status: number, userId?: number) =>
  NextResponse.json<TgError>({ error, userId }, { status, headers: NO_STORE });

async function prepare(request: NextRequest, params: Promise<{ id: string }>) {
  const auth = await authTgRequest(request);
  if (!auth.ok) return { res: fail(auth.error, auth.status, auth.userId) } as const;
  const { id } = await params;
  if (!UUID_RE.test(id)) return { res: fail("not-found", 404) } as const;
  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return { res: fail("db-unavailable", 503) } as const;
  return { auth, id, sb } as const;
}

type Sb = NonNullable<ReturnType<typeof getSupabaseServerClient>>;

/** Замовлення шукаємо через його копію в CRM: id замовлення з клієнта не приймаємо. */
async function orderIdOf(sb: Sb, leadId: string): Promise<string | null> {
  const { data } = await sb
    .from("leads")
    .select("lead_number, source")
    .eq("id", leadId)
    .maybeSingle();
  const lead = data as { lead_number: string; source: string } | null;
  if (lead?.source !== "order") return null;
  const { data: od } = await sb
    .from("orders")
    .select("id")
    .eq("order_number", lead.lead_number)
    .maybeSingle();
  return (od as { id: string } | null)?.id ?? null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const p = await prepare(request, params);
  if ("res" in p) return p.res;
  const detail = await leadDetail(p.sb, p.id);
  return detail
    ? NextResponse.json<TgLeadDetail>(detail, { headers: NO_STORE })
    : fail("not-found", 404);
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const p = await prepare(request, params);
  if ("res" in p) return p.res;
  const parsed = PatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("bad-request", 400);
  const body = parsed.data;
  const { sb, id, auth } = p;

  let error: string | null = null;
  switch (body.op) {
    case "status": {
      if (!(await setLeadStatus(sb, id, body.status, auth.by))) error = "Не вдалося змінити статус";
      break;
    }
    case "orderStatus": {
      const orderId = await orderIdOf(sb, id);
      if (!orderId || !(await setOrderStatus(sb, orderId, body.status, auth.by)))
        error = "Не вдалося змінити статус";
      break;
    }
    case "touch": {
      const r = await addTouch(
        sb,
        id,
        { channel: body.channel, outcome: body.outcome, note: body.note },
        auth.by,
        body.next,
      );
      if (!r.ok) error = "Не вдалося записати";
      break;
    }
    case "next": {
      if (!(await setNextAction(sb, id, body.kind, body.at, body.note ?? null)))
        error = "Не вдалося зберегти крок";
      else await refreshLeadCard(sb, id);
      break;
    }
    case "close": {
      if (!(await closeLead(sb, id, body.status, body.reason, auth.by)))
        error = "Не вдалося закрити — статус уже змінився";
      break;
    }
    case "payment": {
      const orderId = await orderIdOf(sb, id);
      if (!orderId || !(await setOrderPayment(sb, orderId, body.prepaid)))
        error = "Не вдалося змінити оплату";
      break;
    }
    case "manager": {
      const r = await saveLeadManager(sb, id, body.value);
      if (!r.ok) error = r.error;
      break;
    }
    case "notes": {
      const r = await saveLeadNotes(sb, id, body.value);
      if (!r.ok) error = r.error;
      break;
    }
    case "value": {
      const r = await saveLeadValue(sb, id, body.value);
      if (!r.ok) error = r.error;
      break;
    }
    case "reason": {
      const r = await saveLeadReason(sb, id, body.kind, body.value);
      if (!r.ok) error = r.error;
      break;
    }
    case "income": {
      const r = await saveLeadIncome(sb, id, body.value);
      if (!r.ok) error = r.error;
      break;
    }
    case "addItem":
    case "updateItem":
    case "removeItem": {
      const r = await editLeadItems(
        sb,
        id,
        body.op === "addItem"
          ? { op: "add", slug: body.slug, name: body.name, qty: body.qty, price: body.price }
          : body.op === "updateItem"
            ? { op: "update", key: body.key, qty: body.qty, price: body.price }
            : { op: "remove", key: body.key },
      );
      if (!r.ok) error = r.error;
      break;
    }
  }
  if (error) return fail(error, 409);

  // CRM динамічна, але сторінки могли лишитись у клієнтському кеші роутера — скидаємо.
  revalidatePath(`/admin/leads/${id}`);
  revalidatePath("/admin/leads");

  const detail = await leadDetail(sb, id);
  return detail
    ? NextResponse.json<TgLeadDetail>(detail, { headers: NO_STORE })
    : fail("not-found", 404);
}
