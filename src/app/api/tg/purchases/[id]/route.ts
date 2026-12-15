// PATCH  /api/tg/purchases/<id> — «Приїхало» / назад у «Їде» або правка закупки.
// DELETE /api/tg/purchases/<id> — видалити (замовили помилково).
// У відповідь — увесь список, щоб екран одразу показав нові підсумки.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { authTgRequest } from "@/lib/tg-app/auth";
import {
  PurchasePatchSchema,
  deletePurchase,
  listPurchases,
  setArrived,
  updatePurchase,
} from "@/lib/tg-app/purchases";
import type { TgError, TgPurchasesResponse } from "@/lib/tg-app/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const Id = z.string().uuid();

const fail = (error: string, status: number, userId?: number) =>
  NextResponse.json<TgError>({ error, userId }, { status, headers: NO_STORE });

async function prepare(request: NextRequest, params: Promise<{ id: string }>) {
  const auth = await authTgRequest(request);
  if (!auth.ok) return { res: fail(auth.error, auth.status, auth.userId) } as const;
  const id = Id.safeParse((await params).id);
  if (!id.success) return { res: fail("not-found", 404) } as const;
  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return { res: fail("db-unavailable", 503) } as const;
  return { sb, id: id.data } as const;
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const p = await prepare(request, ctx.params);
  if ("res" in p) return p.res;
  const parsed = PurchasePatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("bad-request", 400);
  const body = parsed.data;
  const r =
    body.op === "arrived"
      ? await setArrived(p.sb, p.id, body.on)
      : await updatePurchase(p.sb, p.id, body.data);
  if (!r.ok) return fail(r.error, 409);
  return NextResponse.json<TgPurchasesResponse>(
    { items: await listPurchases(p.sb).catch(() => []) },
    { headers: NO_STORE },
  );
}

export async function DELETE(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const p = await prepare(request, ctx.params);
  if ("res" in p) return p.res;
  const r = await deletePurchase(p.sb, p.id);
  if (!r.ok) return fail(r.error, 409);
  return NextResponse.json<TgPurchasesResponse>(
    { items: await listPurchases(p.sb).catch(() => []) },
    { headers: NO_STORE },
  );
}
