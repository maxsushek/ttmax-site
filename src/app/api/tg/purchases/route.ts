// GET  /api/tg/purchases — вкладка «Закупки»: усе, що замовили (їде й приїхало).
// GET  /api/tg/purchases?rate=EUR&date=YYYY-MM-DD — курс НБУ для підказки у формі.
// POST /api/tg/purchases — нова закупка.
// Доступ — як у решти /api/tg/*: підпис Telegram і власник або менеджер (lib/tg-app/auth.ts).
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { authTgRequest } from "@/lib/tg-app/auth";
import {
  PurchaseInputSchema,
  createPurchase,
  listPurchases,
  nbuRate,
  pastDate,
} from "@/lib/tg-app/purchases";
import type { TgError, TgPurchasesResponse } from "@/lib/tg-app/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const fail = (error: string, status: number, userId?: number) =>
  NextResponse.json<TgError>({ error, userId }, { status, headers: NO_STORE });

export async function GET(request: NextRequest) {
  const auth = await authTgRequest(request);
  if (!auth.ok) return fail(auth.error, auth.status, auth.userId);

  const cc = request.nextUrl.searchParams.get("rate");
  if (cc !== null) {
    const date = pastDate.safeParse(request.nextUrl.searchParams.get("date"));
    if ((cc !== "EUR" && cc !== "USD") || !date.success) return fail("bad-request", 400);
    return NextResponse.json({ rate: await nbuRate(cc, date.data) }, { headers: NO_STORE });
  }

  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return fail("db-unavailable", 503);
  try {
    return NextResponse.json<TgPurchasesResponse>(
      { items: await listPurchases(sb) },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("tg purchases failed:", e instanceof Error ? e.message : e);
    return fail("db-error", 503);
  }
}

export async function POST(request: NextRequest) {
  const auth = await authTgRequest(request);
  if (!auth.ok) return fail(auth.error, auth.status, auth.userId);
  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return fail("db-unavailable", 503);
  const parsed = PurchaseInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("bad-request", 400);
  const r = await createPurchase(sb, parsed.data, auth.by);
  if (!r.ok) return fail(r.error, 409);
  return NextResponse.json<TgPurchasesResponse & { id: string }>(
    { id: r.id, items: await listPurchases(sb).catch(() => []) },
    { headers: NO_STORE },
  );
}
