// GET /api/tg/products?q=… — пошук товару в каталозі, щоб менеджер додав його в заявку чи
// замовлення (мини-застосунок CRM). Ціни — з адмінки поверх коду (lib/crm/price.ts).
import { NextResponse, type NextRequest } from "next/server";
import { authTgRequest } from "@/lib/tg-app/auth";
import { getAllProducts, isInStock } from "@/data/catalog";
import { applyOverrides, getOverrides } from "@/lib/catalog/overrides";
import { isWithdrawn } from "@/lib/catalog/hidden";
import { effectivePrice } from "@/lib/crm/price";
import { searchKey } from "@/lib/crm/search";
import { getMediaMap, pickPrimary } from "@/lib/media/get";
import { cldUrl } from "@/lib/cloudinary/url";
import type { TgError, TgProduct } from "@/lib/tg-app/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_RESULTS = 12;

export async function GET(request: NextRequest) {
  const auth = await authTgRequest(request);
  if (!auth.ok) {
    return NextResponse.json<TgError>(
      { error: auth.error, userId: auth.userId },
      { status: auth.status, headers: NO_STORE },
    );
  }
  // Кирилиця й латиниця — однаково: «корбел» знайде «Petr Korbel» (lib/crm/search.ts).
  const tokens = searchKey(request.nextUrl.searchParams.get("q") ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 6);
  if (!tokens.length) return NextResponse.json({ items: [] as TgProduct[] }, { headers: NO_STORE });

  const scored = getAllProducts()
    .filter((p) => !isWithdrawn(p))
    .map((p) => {
      const name = searchKey(p.name.ua);
      const hay = `${name} ${searchKey(p.name.ru)} ${searchKey(p.model)} ${searchKey(p.slug)}`;
      let score = 0;
      for (const t of tokens) {
        if (name.includes(t)) score += 2;
        else if (hay.includes(t)) score += 1;
        else return null; // кожне слово запиту має десь зустрітися
      }
      // Назва починається із запиту («мʼячі» → «Мʼячі S40+», а не «Сумка для мʼячів»).
      if (name.startsWith(tokens[0]!)) score += 1;
      return { p, score };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    // За однакового збігу коротша назва — точніше влучання («Tenergy 05» раніше за ракетку з нею).
    .sort((a, b) => b.score - a.score || a.p.name.ua.length - b.p.name.ua.length)
    .slice(0, MAX_RESULTS);

  const [ov, media] = await Promise.all([
    getOverrides().catch(() => ({})),
    getMediaMap().catch(() => null),
  ]);
  const items: TgProduct[] = scored.map(({ p }) => {
    const m = media ? pickPrimary(media, "product", p.slug) : null;
    return {
      slug: p.slug,
      name: p.name.ua,
      price: effectivePrice(p, ov),
      inStock: isInStock(applyOverrides(p, ov)),
      onOrder: Boolean(p.onOrder),
      photo: m ? cldUrl(m.publicId, { w: 120, h: 120, crop: "pad", bg: "auto" }) || null : null,
    };
  });
  return NextResponse.json({ items }, { headers: NO_STORE });
}
