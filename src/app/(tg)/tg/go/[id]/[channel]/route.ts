// /tg/go/<id заявки>/<call|whatsapp|viber|sms>?e=…&s=… — перекидає з мини-застосунку в дзвінок
// чи месенджер. Навіщо так, а не tel: прямо в кнопці — див. lib/tg-app/go.ts.
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { greeting } from "@/lib/crm/cadence";
import { GO_CHANNELS, verifyGo, type GoChannel } from "@/lib/tg-app/go";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
};

function page(text: string, status: number): Response {
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TT-MAX</title><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090B;color:#F5F5F7;font:16px/1.5 -apple-system,system-ui,sans-serif;text-align:center;padding:24px">${text}</body>`;
  return new Response(html, {
    status,
    headers: { ...HEADERS, "Content-Type": "text/html; charset=utf-8" },
  });
}

/** Що хоче клієнт — для привітання (товар швидкого замовлення або перша позиція кошика). */
function whatOf(attr: Record<string, unknown> | null, source: string): string | null {
  if (!attr || source === "blog-consult") return null;
  if (typeof attr.product === "string" && attr.product.trim()) return attr.product.trim();
  const first = Array.isArray(attr.cart_items)
    ? (attr.cart_items[0] as Record<string, unknown> | undefined)
    : undefined;
  return typeof first?.name === "string" ? first.name : null;
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string; channel: string }> }) {
  const { id, channel } = await ctx.params;
  const url = new URL(req.url);
  if (!/^[0-9a-f-]{36}$/.test(id) || !GO_CHANNELS.includes(channel as GoChannel))
    return page("Посилання не знайдено.", 404);
  const ch = channel as GoChannel;
  if (!verifyGo(id, ch, url.searchParams.get("e"), url.searchParams.get("s"))) {
    return page("Посилання застаріло. Поверніться в Telegram і натисніть кнопку ще раз.", 403);
  }

  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return page("Немає звʼязку з базою. Спробуйте ще раз.", 503);
  const { data } = await sb
    .from("leads")
    .select("phone, name, locale, source, lead_number, attribution")
    .eq("id", id)
    .maybeSingle();
  const l = data as {
    phone: string;
    name: string;
    locale: string;
    source: string;
    lead_number: string;
    attribution: Record<string, unknown> | null;
  } | null;
  const digits = (l?.phone ?? "").replace(/\D/g, "");
  if (!l || digits.length < 9) return page("У заявці немає номера телефону.", 404);

  const text = greeting(l.name, {
    what: whatOf(l.attribution, l.source),
    order: l.source === "order" ? l.lead_number : null,
    ru: l.locale === "ru",
  });
  const body = encodeURIComponent(text);
  const target: Record<GoChannel, string> = {
    call: `tel:+${digits}`,
    whatsapp: `whatsapp://send?phone=${digits}&text=${body}`,
    // Viber не приймає текст для чату з номером — привітання мини-застосунок кладе в буфер обміну.
    viber: `viber://chat?number=%2B${digits}`,
    sms: `sms:+${digits}?&body=${body}`,
  };
  return new Response(null, { status: 302, headers: { ...HEADERS, Location: target[ch] } });
}
