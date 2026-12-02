// src/app/api/admin/promo/route.ts
// Промокоди: додати чи змінити (POST) і видалити (DELETE) — лише адмін. У таблиці немає policy,
// тож пишемо service-role ключем після перевірки адміна (як /api/admin/overrides).
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAdmin } from "@/lib/auth/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isPromoCodeFormat, normalizePromoCode } from "@/lib/promo/code";
import { isYmd, kyivDayStartIso, nextYmd } from "@/lib/promo/period";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Ymd = z.string().refine(isYmd, "Дата у форматі РРРР-ММ-ДД").nullable();

const UpsertSchema = z.object({
  code: z
    .string()
    .max(64)
    .transform(normalizePromoCode)
    .refine(isPromoCodeFormat, "Код — латинські літери й цифри, 3–32 знаки"),
  percent: z.number().int().min(1).max(50),
  active: z.boolean(),
  /** Календарні дати за Києвом; endsOn — включно. */
  startsOn: Ymd,
  endsOn: Ymd,
  note: z.string().trim().max(300).nullable(),
  /** true — новий код: якщо такий уже є, не перезаписувати. */
  create: z.boolean().optional(),
});

export async function POST(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = UpsertSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "Перевірте поля";
    return NextResponse.json({ error: first }, { status: 400 });
  }
  const { code, percent, active, startsOn, endsOn, note, create } = parsed.data;

  const starts_at = startsOn ? kyivDayStartIso(startsOn) : null;
  const ends_at = endsOn ? kyivDayStartIso(nextYmd(endsOn)) : null;
  if (starts_at && ends_at && Date.parse(ends_at) <= Date.parse(starts_at)) {
    return NextResponse.json({ error: "Дата завершення раніше за початок" }, { status: 400 });
  }

  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return NextResponse.json({ error: "База недоступна" }, { status: 500 });

  const fields = { percent, active, starts_at, ends_at, note: note || null };
  if (create) {
    const { error } = await sb.from("promo_codes").insert({ code, ...fields });
    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: `Код ${code} уже є` }, { status: 409 });
      }
      console.error("[admin/promo] insert error:", error.message, error.code);
      return NextResponse.json({ error: "Не вдалося зберегти" }, { status: 500 });
    }
  } else {
    const { data, error } = await sb
      .from("promo_codes")
      .update(fields)
      .eq("code", code)
      .select("code");
    if (error) {
      console.error("[admin/promo] update error:", error.message, error.code);
      return NextResponse.json({ error: "Не вдалося зберегти" }, { status: 500 });
    }
    if (!data?.length) return NextResponse.json({ error: "Код не знайдено" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, code });
}

export async function DELETE(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const code = normalizePromoCode(new URL(request.url).searchParams.get("code") ?? "");
  if (!isPromoCodeFormat(code)) {
    return NextResponse.json({ error: "Невірний код" }, { status: 400 });
  }

  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return NextResponse.json({ error: "База недоступна" }, { status: 500 });

  // Код, яким уже оформлювали замовлення (навіть скасоване), не видаляємо — лише вимикаємо:
  // інакше в історії замовлень лишиться код, якого ніде немає.
  const { count, error } = await sb
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("promo_code", code);
  if (error) {
    console.error("[admin/promo] usage check error:", error.message, error.code);
    return NextResponse.json({ error: "Не вдалося перевірити замовлення" }, { status: 500 });
  }
  if ((count ?? 0) > 0) {
    return NextResponse.json(
      { error: "Цим кодом уже оформлювали замовлення — його можна лише вимкнути" },
      { status: 409 },
    );
  }

  const { error: delError } = await sb.from("promo_codes").delete().eq("code", code);
  if (delError) {
    console.error("[admin/promo] delete error:", delError.message, delError.code);
    return NextResponse.json({ error: "Не вдалося видалити" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
