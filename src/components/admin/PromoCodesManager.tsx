// src/components/admin/PromoCodesManager.tsx
// Промокоди: форма нового коду й список із правкою в рядку → /api/admin/promo.
// Дати — календарні за Києвом; «діє до» — включно (перетворення — lib/promo/period.ts на сервері).
"use client";

import { useState } from "react";
import { isPromoCodeFormat, normalizePromoCode } from "@/lib/promo/code";
import { kyivYmd } from "@/lib/promo/period";
import { cn } from "@/utils/cn";

export type PromoCodeView = {
  code: string;
  percent: number;
  active: boolean;
  /** «РРРР-ММ-ДД» або "" — без обмеження. */
  startsOn: string;
  endsOn: string;
  note: string;
  /** Замовлення з кодом без скасованих і повернених: кількість, виручка, сума знижок. */
  orders: number;
  revenue: number;
  discount: number;
  /** Кодом оформлювали хоч одне замовлення — тоді лише вимкнути, не видалити. */
  used: boolean;
};

type Draft = Pick<PromoCodeView, "percent" | "active" | "startsOn" | "endsOn" | "note">;

const draftOf = (r: Draft): Draft => ({
  percent: r.percent,
  active: r.active,
  startsOn: r.startsOn,
  endsOn: r.endsOn,
  note: r.note,
});

const sameDraft = (a: Draft, b: Draft) =>
  a.percent === b.percent &&
  a.active === b.active &&
  a.startsOn === b.startsOn &&
  a.endsOn === b.endsOn &&
  a.note === b.note;

const fmt = (n: number) => new Intl.NumberFormat("uk-UA").format(Math.round(n)) + " ₴";

const LABEL = "mb-1 block text-[11px] font-bold uppercase tracking-[0.1em] text-[#888]";
const INPUT =
  "w-full rounded-lg border border-white/10 bg-[#0E1117] px-3 py-2 text-sm text-white outline-none placeholder:text-[#555] focus:border-[#E8FF47]/50";
const PRIMARY =
  "rounded-lg bg-[#E8FF47] px-4 py-2 text-sm font-black uppercase tracking-[0.06em] text-black transition-opacity hover:opacity-90 disabled:opacity-40";

function statusOf(d: Draft): { label: string; cls: string } {
  const today = kyivYmd(new Date().toISOString());
  if (!d.active) return { label: "вимкнено", cls: "text-[#888]" };
  if (d.endsOn && d.endsOn < today) return { label: "строк минув", cls: "text-[#FF6B81]" };
  if (d.startsOn && d.startsOn > today) return { label: "ще не почався", cls: "text-[#FFB547]" };
  return { label: "діє", cls: "text-[#2ED573]" };
}

/** null — успіх, рядок — текст помилки. */
async function request(method: "POST" | "DELETE", body: unknown): Promise<string | null> {
  try {
    const res =
      method === "DELETE"
        ? await fetch(`/api/admin/promo?code=${encodeURIComponent(String(body))}`, {
            method: "DELETE",
          })
        : await fetch("/api/admin/promo", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
    if (res.ok) return null;
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    return data?.error ?? `Помилка ${res.status}`;
  } catch {
    return "Немає зв'язку з сервером";
  }
}

export function PromoCodesManager({ initial }: { initial: PromoCodeView[] }) {
  const [rows, setRows] = useState<PromoCodeView[]>(initial);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(initial.map((r) => [r.code, draftOf(r)])),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ code: string; text: string; ok: boolean } | null>(null);

  const [nCode, setNCode] = useState("");
  const [nPercent, setNPercent] = useState("5");
  const [nStarts, setNStarts] = useState("");
  const [nEnds, setNEnds] = useState("");
  const [nNote, setNNote] = useState("");
  const [nBusy, setNBusy] = useState(false);
  const [nError, setNError] = useState<string | null>(null);

  const edit = (code: string, patch: Partial<Draft>) =>
    setDrafts((ds) => {
      const cur = ds[code];
      return cur ? { ...ds, [code]: { ...cur, ...patch } } : ds;
    });

  const save = async (r: PromoCodeView) => {
    const d = drafts[r.code];
    if (!d) return;
    if (d.startsOn && d.endsOn && d.endsOn < d.startsOn) {
      setNotice({ code: r.code, text: "Дата завершення раніше за початок", ok: false });
      return;
    }
    setBusy(r.code);
    setNotice(null);
    const err = await request("POST", {
      code: r.code,
      percent: d.percent,
      active: d.active,
      startsOn: d.startsOn || null,
      endsOn: d.endsOn || null,
      note: d.note.trim() || null,
    });
    setBusy(null);
    if (err) {
      setNotice({ code: r.code, text: err, ok: false });
      return;
    }
    setRows((rs) => rs.map((x) => (x.code === r.code ? { ...x, ...d, note: d.note.trim() } : x)));
    setNotice({ code: r.code, text: "Збережено", ok: true });
  };

  const remove = async (r: PromoCodeView) => {
    if (!window.confirm(`Видалити код ${r.code}? Його не можна буде відновити.`)) return;
    setBusy(r.code);
    setNotice(null);
    const err = await request("DELETE", r.code);
    setBusy(null);
    if (err) {
      setNotice({ code: r.code, text: err, ok: false });
      return;
    }
    setRows((rs) => rs.filter((x) => x.code !== r.code));
  };

  const create = async () => {
    const code = normalizePromoCode(nCode);
    const percent = Number(nPercent);
    if (!isPromoCodeFormat(code)) {
      setNError("Код — латинські літери й цифри, 3–32 знаки (можна «-» і «_»).");
      return;
    }
    if (!Number.isInteger(percent) || percent < 1 || percent > 50) {
      setNError("Знижка — ціле число від 1 до 50 %.");
      return;
    }
    if (nStarts && nEnds && nEnds < nStarts) {
      setNError("Дата завершення раніше за початок.");
      return;
    }
    if (rows.some((r) => r.code === code)) {
      setNError(`Код ${code} уже є.`);
      return;
    }
    setNBusy(true);
    setNError(null);
    const err = await request("POST", {
      create: true,
      code,
      percent,
      active: true,
      startsOn: nStarts || null,
      endsOn: nEnds || null,
      note: nNote.trim() || null,
    });
    setNBusy(false);
    if (err) {
      setNError(err);
      return;
    }
    const row: PromoCodeView = {
      code,
      percent,
      active: true,
      startsOn: nStarts,
      endsOn: nEnds,
      note: nNote.trim(),
      orders: 0,
      revenue: 0,
      discount: 0,
      used: false,
    };
    setRows((rs) => [row, ...rs]);
    setDrafts((ds) => ({ ...ds, [code]: draftOf(row) }));
    setNotice({ code, text: "Код додано — діє одразу", ok: true });
    setNCode("");
    setNStarts("");
    setNEnds("");
    setNNote("");
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
        <h2 className="mb-4 text-[13px] font-black uppercase tracking-[0.08em]">Новий код</h2>
        <div className="grid gap-3 sm:grid-cols-[1.3fr_0.7fr_1fr_1fr]">
          <div>
            <label htmlFor="promo-new-code" className={LABEL}>
              Код
            </label>
            <input
              id="promo-new-code"
              value={nCode}
              onChange={(e) => {
                setNCode(e.target.value);
                setNError(null);
              }}
              placeholder="Напр. CLUB10"
              maxLength={32}
              spellCheck={false}
              autoComplete="off"
              className={cn(INPUT, "font-mono uppercase placeholder:normal-case")}
            />
          </div>
          <div>
            <label htmlFor="promo-new-percent" className={LABEL}>
              Знижка, %
            </label>
            <input
              id="promo-new-percent"
              type="number"
              inputMode="numeric"
              min={1}
              max={50}
              step={1}
              value={nPercent}
              onChange={(e) => setNPercent(e.target.value)}
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="promo-new-starts" className={LABEL}>
              Діє з
            </label>
            <input
              id="promo-new-starts"
              type="date"
              value={nStarts}
              onChange={(e) => setNStarts(e.target.value)}
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="promo-new-ends" className={LABEL}>
              Діє до (включно)
            </label>
            <input
              id="promo-new-ends"
              type="date"
              value={nEnds}
              onChange={(e) => setNEnds(e.target.value)}
              className={INPUT}
            />
          </div>
        </div>
        <div className="mt-3">
          <label htmlFor="promo-new-note" className={LABEL}>
            Нотатка — бачите лише ви
          </label>
          <input
            id="promo-new-note"
            value={nNote}
            onChange={(e) => setNNote(e.target.value)}
            placeholder="Звідки код: банер, партнер, тренер"
            maxLength={300}
            className={INPUT}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={create} disabled={nBusy} className={PRIMARY}>
            {nBusy ? "Додаю…" : "Додати код"}
          </button>
          {nError && <span className="text-sm text-[#FF6B81]">{nError}</span>}
          {!nError && (
            <span className="text-[11px] text-[#666]">
              Дати можна не вказувати — тоді код діє, доки його не вимкнете.
            </span>
          )}
        </div>
      </section>

      {rows.length === 0 ? (
        <p className="text-sm text-[#888]">Кодів ще немає.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const d = drafts[r.code] ?? draftOf(r);
            const st = statusOf(d);
            const dirty = !sameDraft(d, draftOf(r));
            return (
              <li
                key={r.code}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-lg font-black tracking-wider text-white">
                      {r.code}
                    </span>
                    <span
                      className={cn("text-[11px] font-bold uppercase tracking-[0.1em]", st.cls)}
                    >
                      {st.label}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#888]">
                    {r.orders > 0
                      ? `${r.orders} замовл. · ${fmt(r.revenue)} · знижок ${fmt(r.discount)}`
                      : "замовлень ще немає"}
                  </div>
                </div>

                <div className="mt-3 grid items-end gap-3 sm:grid-cols-[0.6fr_1fr_1fr_auto]">
                  <div>
                    <label htmlFor={`promo-${r.code}-percent`} className={LABEL}>
                      Знижка, %
                    </label>
                    <input
                      id={`promo-${r.code}-percent`}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={50}
                      step={1}
                      value={d.percent}
                      onChange={(e) =>
                        edit(r.code, { percent: Math.trunc(Number(e.target.value)) })
                      }
                      className={INPUT}
                    />
                  </div>
                  <div>
                    <label htmlFor={`promo-${r.code}-starts`} className={LABEL}>
                      Діє з
                    </label>
                    <input
                      id={`promo-${r.code}-starts`}
                      type="date"
                      value={d.startsOn}
                      onChange={(e) => edit(r.code, { startsOn: e.target.value })}
                      className={INPUT}
                    />
                  </div>
                  <div>
                    <label htmlFor={`promo-${r.code}-ends`} className={LABEL}>
                      Діє до (включно)
                    </label>
                    <input
                      id={`promo-${r.code}-ends`}
                      type="date"
                      value={d.endsOn}
                      onChange={(e) => edit(r.code, { endsOn: e.target.value })}
                      className={INPUT}
                    />
                  </div>
                  <label className="flex min-h-[38px] cursor-pointer items-center gap-2 text-sm text-white">
                    <input
                      type="checkbox"
                      checked={d.active}
                      onChange={(e) => edit(r.code, { active: e.target.checked })}
                      className="h-4 w-4 accent-[#E8FF47]"
                    />
                    Увімкнено
                  </label>
                </div>

                <div className="mt-3">
                  <label htmlFor={`promo-${r.code}-note`} className={LABEL}>
                    Нотатка
                  </label>
                  <input
                    id={`promo-${r.code}-note`}
                    value={d.note}
                    onChange={(e) => edit(r.code, { note: e.target.value })}
                    maxLength={300}
                    className={INPUT}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => save(r)}
                    disabled={!dirty || busy === r.code}
                    className={PRIMARY}
                  >
                    {busy === r.code ? "Збереження…" : "Зберегти"}
                  </button>
                  {!r.used && (
                    <button
                      type="button"
                      onClick={() => remove(r)}
                      disabled={busy === r.code}
                      className="rounded-lg border border-white/10 px-3 py-2 text-[12px] font-bold uppercase tracking-[0.06em] text-[#bbb] transition-colors hover:border-[#FF6B81]/50 hover:text-[#FF6B81] disabled:opacity-40"
                    >
                      Видалити
                    </button>
                  )}
                  {notice?.code === r.code && (
                    <span
                      className={cn("text-sm", notice.ok ? "text-[#2ED573]" : "text-[#FF6B81]")}
                    >
                      {notice.text}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
