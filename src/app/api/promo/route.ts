// src/app/api/promo/route.ts
// Перевірка промокоду з оформлення: чи діє код і на які позиції кошика. Нічого не записує.
// Остаточно знижку рахує /api/orders тими самими функціями (lib/promo) — тут лише попередній показ.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getProductBySlug } from "@/data/catalog";
import { getOverrides, applyOverrides } from "@/lib/catalog/overrides";
import { normalizePromoCode, promoDiscount } from "@/lib/promo/code";
import { promoEligible } from "@/lib/promo/eligibility";
import { lookupPromo } from "@/lib/promo/lookup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Schema = z.object({
  code: z.string().max(64),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(120),
        price: z.number().nonnegative().max(1_000_000),
        qty: z.number().int().positive().max(999),
      }),
    )
    .min(1)
    .max(50),
});

// ⚠️ Ліміт спроб з однієї адреси: без нього коди можна перебирати скриптом. Людина вводить код
// раз-два, тож 10 на хвилину — із запасом.
const buckets = new Map<string, { count: number; reset: number }>();
const LIMIT = 10;
const WINDOW_MS = 60_000;

function isLimited(ip: string): boolean {
  const now = Date.now();
  const bucket = buckets.get(ip);
  if (!bucket || bucket.reset < now) {
    buckets.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > LIMIT;
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (isLimited(ip)) {
    return NextResponse.json({ ok: false, reason: "too_many" }, { status: 429 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = Schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const found = await lookupPromo(normalizePromoCode(parsed.data.code));
  if (!found.ok) return NextResponse.json({ ok: false, reason: found.reason });

  // Ціни тут з кошика: показ попередній, а ціну кожної позиції перевіряє /api/orders (409).
  const overrides = await getOverrides();
  const eligibleIds: string[] = [];
  let eligibleSubtotal = 0;
  for (const it of parsed.data.items) {
    const product = getProductBySlug(it.productId.split("__")[0] ?? "");
    if (!product || !promoEligible(applyOverrides(product, overrides), it.price)) continue;
    eligibleIds.push(it.productId);
    eligibleSubtotal += it.price * it.qty;
  }

  const discount = promoDiscount(eligibleSubtotal, found.percent);
  if (discount <= 0) return NextResponse.json({ ok: false, reason: "no_eligible" });

  return NextResponse.json({
    ok: true,
    code: found.code,
    percent: found.percent,
    eligibleIds,
    discount,
  });
}
