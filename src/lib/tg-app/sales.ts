// src/lib/tg-app/sales.ts — вкладка «Продажі» мини-застосунку CRM.
//
// Продаж = заявка чи замовлення зі статусом «Викупив» (won) + продажі не з сайту (Instagram,
// телефон, особисто): вони записуються як leads із source = "manual" одразу у статусі won.
// Так виручка й дохід — в одній таблиці з рештою CRM, і звіти не треба зводити з таблицею.
// Дохід (income_uah, міграція 0016) вводить власник; на сайт і в аналітику він не йде.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, LeadItem } from "@/lib/supabase/types";
import { derivedItems, itemsTotal, readItems } from "@/lib/crm/items";
import { newLeadItem } from "@/lib/crm/lead-items";
import { signLeadEvent } from "@/lib/telegram/crm";
import { getOverrides } from "@/lib/catalog/overrides";
import { UA_PHONE, phoneDigits, phoneE164 } from "@/utils/phone";
import { orderGoodsUah, saleChannelOf } from "./data";
import type { TgNewSale, TgSale } from "./types";

type Sb = SupabaseClient<Database>;

/** Продажів за весь час — десятки на місяць; 500 вистачить надовго, а egress лишається малим. */
const SALES_LIMIT = 500;

type SaleRow = {
  id: string;
  lead_number: string;
  created_at: string;
  won_at: string | null;
  name: string;
  source: string;
  value_uah: number | null;
  income_uah: number | null;
  items: unknown;
  product: string | null;
  product_slug: string | null;
  cart: unknown;
  channel: string | null;
  imported: string | null;
};

type OrderLite = {
  order_number: string;
  total_uah: number;
  shipping_uah: number;
  order_items: { brand: string; model: string; qty: number }[] | null;
};

export async function listSales(sb: Sb): Promise<TgSale[]> {
  const { data, error } = await sb
    .from("leads")
    .select(
      "id, lead_number, created_at, won_at, name, source, value_uah, income_uah, items, product:attribution->>product, product_slug:attribution->>productSlug, cart:attribution->cart_items, channel:attribution->>channel, imported:attribution->>importedFrom",
    )
    .eq("status", "won")
    .order("won_at", { ascending: false, nullsFirst: false })
    .limit(SALES_LIMIT);
  if (error) throw new Error(error.code ?? "sales");
  const rows = (data ?? []) as unknown as SaleRow[];

  // Викуплені замовлення: склад і сума — із самого замовлення.
  const nums = rows.filter((r) => r.source === "order").map((r) => r.lead_number);
  const orders = new Map<string, OrderLite>();
  if (nums.length) {
    const { data: od } = await sb
      .from("orders")
      .select("order_number, total_uah, shipping_uah, order_items(brand, model, qty)")
      .in("order_number", nums);
    for (const o of (od ?? []) as unknown as OrderLite[]) orders.set(o.order_number, o);
  }
  const ov = await getOverrides().catch(() => ({}));

  return rows.map((r) => {
    const o = r.source === "order" ? orders.get(r.lead_number) : undefined;
    const lineItems = o
      ? []
      : (readItems(r.items) ??
        derivedItems(
          r.source,
          { product: r.product, productSlug: r.product_slug, cart_items: r.cart },
          ov,
        ));
    const names = o?.order_items?.length
      ? o.order_items.map((i) => ({ name: `${i.brand} ${i.model}`.trim(), qty: i.qty }))
      : lineItems;
    const first = names[0];
    const more = Math.max(0, names.length - 1);
    return {
      id: r.id,
      number: r.lead_number,
      at: r.won_at ?? r.created_at,
      name: r.name,
      source: r.source,
      channel: r.source === "manual" ? (saleChannelOf(r.channel) ?? "other") : null,
      what: first
        ? `${first.name}${first.qty > 1 ? ` ×${first.qty}` : ""}`
        : r.source === "blog-consult"
          ? r.product
          : null,
      more,
      rest: more
        ? names
            .slice(1)
            .map((i) => i.name)
            .join(" · ")
        : null,
      // Виручка — за товарами, без доставки (як у таблиці «Продажи»).
      value: o
        ? orderGoodsUah(o)
        : r.value_uah === null
          ? itemsTotal(lineItems)
          : Number(r.value_uah),
      income: r.income_uah === null ? null : Number(r.income_uah),
      imported: Boolean(r.imported),
    };
  });
}

/** Сьогоднішня дата за Києвом: YYYY-MM-DD. */
export const kyivToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(new Date());

export type CreateSaleResult = { ok: true; id: string } | { ok: false; error: string };

/** Продаж не з сайту: одразу «Викупив», без картки в чаті (менеджер сам його й записав). */
export async function createSale(sb: Sb, s: TgNewSale, by: string): Promise<CreateSaleResult> {
  const digits = s.phone ? phoneDigits(s.phone) : "";
  if (digits && !UA_PHONE.test(digits)) return { ok: false, error: "Невірний номер телефону" };
  const items: LeadItem[] = s.items.map((i) => newLeadItem(i.slug, i.name, i.qty, i.price));
  if (!items.length || items.some((i) => !i.name)) return { ok: false, error: "Додайте товар" };

  // Сьогодні — поточний час (щоб «щойно» в списку), інша дата — полудень за Києвом.
  const wonAt = s.date === kyivToday() ? new Date().toISOString() : `${s.date}T10:00:00.000Z`;

  const { data, error } = await sb
    .from("leads")
    .insert({
      name: s.name.trim().slice(0, 80) || "Покупець",
      phone: digits ? phoneE164(digits) : "",
      source: "manual",
      // ⚠️ У базі мова — uk/ru (check leads_locale), тип у types.ts — історично ua/ru.
      locale: "uk" as "ua",
      status: "won",
      // Дата заявки = дата продажу: інакше давній продаж виглядав би «сьогоднішньою заявкою».
      created_at: wonAt,
      won_at: wonAt,
      items,
      value_uah: itemsTotal(items),
      income_uah: s.income,
      notes: s.note.trim() ? s.note.trim().slice(0, 5000) : null,
      attribution: { channel: s.channel },
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createSale failed:", error?.code);
    return { ok: false, error: "Не вдалося зберегти продаж" };
  }
  const id = (data as { id: string }).id;
  await signLeadEvent(sb, id, by).catch(() => undefined);
  return { ok: true, id };
}
