// GET /api/tg/leads — список заявок для мини-застосунку CRM у Telegram (/tg).
// Доступ — підпис Telegram (initData) + список менеджерів: lib/tg-app/auth.ts.
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { authTgRequest } from "@/lib/tg-app/auth";
import { listLeads } from "@/lib/tg-app/data";
import type { TgError, TgLeadsResponse } from "@/lib/tg-app/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const auth = await authTgRequest(request);
  if (!auth.ok) {
    return NextResponse.json<TgError>({ error: auth.error, userId: auth.userId }, { status: auth.status, headers: NO_STORE });
  }
  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return NextResponse.json<TgError>({ error: "db-unavailable" }, { status: 503, headers: NO_STORE });
  try {
    const items = await listLeads(sb);
    const me = auth.user.first_name || auth.user.username || "";
    return NextResponse.json<TgLeadsResponse>({ items, me: { name: me } }, { headers: NO_STORE });
  } catch (err) {
    console.error("[tg-app] list failed:", err instanceof Error ? err.message : err);
    return NextResponse.json<TgError>({ error: "load-failed" }, { status: 500, headers: NO_STORE });
  }
}
