// src/app/(admin)/admin/promo/page.tsx
// Промокоди (рішення власника 02.12.2026): власник додає коди, міняє відсоток і строк, вимикає.
// Правила знижки — у supabase/migrations/0012_promo_codes.sql і lib/promo.
import { requireAdmin } from "@/lib/auth/admin";
import { AdminShell } from "@/components/admin/AdminShell";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { PromoCodesManager, type PromoCodeView } from "@/components/admin/PromoCodesManager";
import { endsAtToInclusiveYmd, kyivYmd } from "@/lib/promo/period";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Промокоди · Admin · TTMAX",
  robots: { index: false, follow: false },
};

async function loadRows(): Promise<{ rows: PromoCodeView[]; error: string | null }> {
  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return { rows: [], error: "База недоступна: немає ключів Supabase." };

  const [codes, orders] = await Promise.all([
    sb
      .from("promo_codes")
      .select("code, percent, active, starts_at, ends_at, note, created_at")
      .order("created_at", { ascending: false }),
    sb
      .from("orders")
      .select("promo_code, total_uah, discount_uah, status")
      .not("promo_code", "is", null)
      .limit(5000),
  ]);
  if (codes.error) {
    return { rows: [], error: `Не вдалося прочитати промокоди: ${codes.error.message}` };
  }

  // Підсумки — без скасованих і повернених; «використаний» — будь-яке замовлення з кодом.
  const stats = new Map<string, { orders: number; revenue: number; discount: number }>();
  const used = new Set<string>();
  for (const o of orders.data ?? []) {
    if (!o.promo_code) continue;
    used.add(o.promo_code);
    if (o.status === "cancelled" || o.status === "refunded") continue;
    const s = stats.get(o.promo_code) ?? { orders: 0, revenue: 0, discount: 0 };
    s.orders += 1;
    s.revenue += Number(o.total_uah);
    s.discount += Number(o.discount_uah ?? 0);
    stats.set(o.promo_code, s);
  }

  const rows = codes.data.map((c) => ({
    code: c.code,
    percent: c.percent,
    active: c.active,
    startsOn: c.starts_at ? kyivYmd(c.starts_at) : "",
    endsOn: c.ends_at ? endsAtToInclusiveYmd(c.ends_at) : "",
    note: c.note ?? "",
    orders: stats.get(c.code)?.orders ?? 0,
    revenue: stats.get(c.code)?.revenue ?? 0,
    discount: stats.get(c.code)?.discount ?? 0,
    used: used.has(c.code),
  }));
  return {
    rows,
    error: orders.error ? `Підсумки замовлень недоступні: ${orders.error.message}` : null,
  };
}

export default async function AdminPromoPage() {
  const admin = await requireAdmin();
  const { rows, error } = await loadRows();

  return (
    <AdminShell email={admin.email}>
      <main className="mx-auto max-w-[980px] px-5 py-8">
        <h1 className="mb-1 text-2xl font-black uppercase tracking-tight">Промокоди</h1>
        <p className="mb-6 max-w-[70ch] text-sm text-[#888]">
          Знижка у відсотках на товари в кошику, крім готових ракеток (у них уже −10 %) і товарів за
          акцією. Безкоштовна доставка рахується від суми до знижки. Зміни діють одразу, без
          передеплою. Код, яким уже оформлювали замовлення, можна лише вимкнути.
        </p>
        {error && (
          <p className="mb-6 rounded-xl border border-[#FF6B81]/30 bg-[#FF6B81]/10 p-4 text-sm text-[#FF6B81]">
            {error}
          </p>
        )}
        <PromoCodesManager initial={rows} />
      </main>
    </AdminShell>
  );
}
