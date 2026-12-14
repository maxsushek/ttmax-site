// Склад заявки (leads.items, lib/crm/items.ts) — лише показ: товари додають і правлять у Telegram
// (мини-застосунок CRM). Чек заявки = сума позицій із ціною.
import type { LeadRow } from "@/lib/supabase/types";
import { itemsTotal, readItems } from "@/lib/crm/items";
import { productPageUrl } from "@/lib/catalog/product-url";

const rub = (n: number) => `${new Intl.NumberFormat("uk-UA").format(Math.round(n))} грн`;

export function ItemsCard({ lead }: { lead: LeadRow }) {
  const items = lead.source === "order" ? null : readItems(lead.items);
  if (!items || items.length === 0) return null;
  const total = itemsTotal(items);

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-[#0E1117] px-4 py-3.5">
      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#666]">
        Товары · {items.length}
      </div>
      <ul className="mt-2.5 space-y-1.5">
        {items.map((it) => {
          const url = productPageUrl(it.slug);
          return (
            <li key={it.id} className="flex items-baseline justify-between gap-3 text-[14px]">
              <span className="min-w-0 text-[#ddd]">
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    {it.name}
                  </a>
                ) : (
                  it.name
                )}
                <span className="ml-1.5 text-[#777]">×{it.qty}</span>
              </span>
              <span
                className="shrink-0 font-bold text-white"
                style={{ fontFamily: "'Barlow',sans-serif" }}
              >
                {it.price === null ? (
                  <span className="font-normal text-[#FFA502]">цену уточнить</span>
                ) : (
                  rub(it.price * it.qty)
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {total !== null && (
        <div className="mt-3 flex items-baseline justify-between border-t border-white/[0.06] pt-2.5 text-[14px]">
          <span className="text-[#888]">Итого по товарам</span>
          <span className="font-bold text-white" style={{ fontFamily: "'Barlow',sans-serif" }}>
            {rub(total)}
          </span>
        </div>
      )}
      <div className="mt-1.5 text-[11px] text-[#444]" style={{ fontFamily: "'Barlow',sans-serif" }}>
        Добавить товар или изменить цену — в Telegram (CRM-приложение); сумма сделки пересчитается
        сама.
      </div>
    </div>
  );
}
