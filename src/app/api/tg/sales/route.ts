// GET  /api/tg/sales — вкладка «Продажі»: усе викуплене (заявки, замовлення, продажі не з сайту).
// POST /api/tg/sales — новий продаж не з сайту (Instagram, телефон, особисто).
// Доступ — як у решти /api/tg/*: підпис Telegram і власник або менеджер (lib/tg-app/auth.ts).
import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { authTgRequest } from "@/lib/tg-app/auth";
import { createSale, kyivToday, listSales } from "@/lib/tg-app/sales";
import { INCOME_MAX } from "@/lib/crm/lead-fields";
import { ITEMS_MAX, ITEM_NAME_MAX, ITEM_PRICE_MAX, ITEM_QTY_MAX } from "@/lib/crm/items";
import type { TgError, TgSalesResponse } from "@/lib/tg-app/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const DAY = 86_400_000;

const SaleSchema = z.object({
  name: z.string().max(80),
  phone: z.string().max(24),
  channel: z.enum(["instagram", "phone", "offline", "other"]),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    // Не з майбутнього й не давніше двох років — від помилки в даті.
    .refine((d) => d <= kyivToday() && Date.parse(d) > Date.now() - 730 * DAY),
  items: z
    .array(
      z.object({
        slug: z
          .string()
          .regex(/^[a-z0-9-]{1,120}$/)
          .nullable(),
        name: z.string().trim().min(1).max(ITEM_NAME_MAX),
        qty: z.number().int().min(1).max(ITEM_QTY_MAX),
        price: z.number().int().min(0).max(ITEM_PRICE_MAX),
      }),
    )
    .min(1)
    .max(ITEMS_MAX),
  income: z.number().int().min(-INCOME_MAX).max(INCOME_MAX).nullable(),
  note: z.string().max(500),
});

const fail = (error: string, status: number, userId?: number) =>
  NextResponse.json<TgError>({ error, userId }, { status, headers: NO_STORE });

async function prepare(request: NextRequest) {
  const auth = await authTgRequest(request);
  if (!auth.ok) return { res: fail(auth.error, auth.status, auth.userId) } as const;
  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return { res: fail("db-unavailable", 503) } as const;
  return { auth, sb } as const;
}

export async function GET(request: NextRequest) {
  const p = await prepare(request);
  if ("res" in p) return p.res;
  try {
    return NextResponse.json<TgSalesResponse>(
      { items: await listSales(p.sb) },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("tg sales failed:", e instanceof Error ? e.message : e);
    return fail("db-error", 503);
  }
}

export async function POST(request: NextRequest) {
  const p = await prepare(request);
  if ("res" in p) return p.res;
  const parsed = SaleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("bad-request", 400);
  const r = await createSale(p.sb, parsed.data, p.auth.by);
  if (!r.ok) return fail(r.error, 409);
  revalidatePath("/admin/leads");
  return NextResponse.json<TgSalesResponse & { id: string }>(
    { id: r.id, items: await listSales(p.sb).catch(() => []) },
    { headers: NO_STORE },
  );
}
