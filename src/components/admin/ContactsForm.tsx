// src/components/admin/ContactsForm.tsx
// Контакти + доставка. Зберігаються в site_settings через /api/admin/settings.
// Порожнэ значення видаляэ рядок → фолбэк на код (siteConfig).
"use client";

import { useState } from "react";
import { CONTACT_KEYS } from "@/lib/contact/keys";

type Values = Record<string, string>;
type Status = "idle" | "saving" | "saved" | "error";

type Field = { key: string; label: string; placeholder?: string; hint?: string };
type Group = { title: string; fields: Field[] };

const GROUPS: Group[] = [
  {
    title: "Контакти",
    fields: [
      {
        key: CONTACT_KEYS.phone,
        label: "Телефон (для посилання tel:)",
        placeholder: "+380501234567",
      },
      {
        key: CONTACT_KEYS.phoneDisplay,
        label: "Телефон (як показувати)",
        placeholder: "+380 50 123 45 67",
      },
      { key: CONTACT_KEYS.email, label: "Email", placeholder: "ttmax.ukraine@gmail.com" },
    ],
  },
  {
    title: "Соцмережі (повні посилання)",
    fields: [
      // ⚠️ Вписувати ВЛАСНИЙ профіль магазину зі шляхом (instagram.com/ваш_акаунт),
      // а не корінь платформи: лише тоді адреса потрапить у підвал і в sameAs розмітки.
      // Порожнє поле = адреса з коду (config/site.ts); немає й там — платформа прихована.
      { key: CONTACT_KEYS.instagram, label: "Instagram", placeholder: "https://www.instagram.com/ваш_акаунт" },
      { key: CONTACT_KEYS.facebook, label: "Facebook", placeholder: "https://facebook.com/…" },
      { key: CONTACT_KEYS.x, label: "X (Twitter)", placeholder: "https://x.com/…" },
      { key: CONTACT_KEYS.tiktok, label: "TikTok", placeholder: "https://www.tiktok.com/@…" },
      { key: CONTACT_KEYS.linkedin, label: "LinkedIn", placeholder: "https://www.linkedin.com/…" },
      { key: CONTACT_KEYS.reddit, label: "Reddit", placeholder: "https://www.reddit.com/user/…" },
      { key: CONTACT_KEYS.telegram, label: "Telegram", placeholder: "https://t.me/ваш_канал" },
      { key: CONTACT_KEYS.youtube, label: "YouTube", placeholder: "https://youtube.com/@…" },
    ],
  },
  {
    title: "Адреса (для SEO / контактів)",
    fields: [
      { key: CONTACT_KEYS.addrStreet, label: "Вулиця, будинок", placeholder: "вул. Хрещатик, 1" },
      { key: CONTACT_KEYS.addrLocality, label: "Місто", placeholder: "Харків" },
      { key: CONTACT_KEYS.addrRegion, label: "Область", placeholder: "Харківська обл." },
      { key: CONTACT_KEYS.addrPostal, label: "Індекс", placeholder: "01001" },
    ],
  },
  {
    title: "Доставка",
    fields: [
      {
        key: CONTACT_KEYS.freeThreshold,
        label: "Безкоштовна доставка від, ₴",
        placeholder: "5000",
        hint: "Сума кошика, з якої доставка стає безкоштовною.",
      },
      {
        key: CONTACT_KEYS.shippingFee,
        label: "Нова Пошта, ₴",
        placeholder: "90",
        hint: "Тариф НП, якщо кошик менший за поріг. Зараз перевізник бере 90 ₴ за посилку до 2 кг.",
      },
      {
        key: CONTACT_KEYS.ukrposhtaFee,
        label: "Укрпошта, ₴",
        placeholder: "80",
        hint: "Тариф Укрпошти. З 01.04.2026 рахується за об'ємом: наші посилки — категорія «Малий» (80 ₴).",
      },
    ],
  },
];

export function ContactsForm({
  initial,
  defaults = {},
  overridden = [],
}: {
  initial: Values;
  defaults?: Values;
  overridden?: string[];
}) {
  const [values, setValues] = useState<Values>(initial);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const wasOverridden = new Set(overridden);

  const update = (key: string, v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }));
    setStatus("idle");
  };

  const save = async () => {
    setStatus("saving");
    setError(null);
    try {
      // Зберігаэмо лише змінене відносно дефолта; повернене до дефолта (раніше переопределене) → видалити.
      const settings: Values = {};
      for (const key of Object.keys(values)) {
        const v = (values[key] ?? "").trim();
        const def = (defaults[key] ?? "").trim();
        if (v !== def) settings[key] = v;
        else if (wasOverridden.has(key)) settings[key] = "";
      }
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus("saved");
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Помилка збереження");
    }
  };

  return (
    <div className="flex flex-col gap-7">
      {GROUPS.map((g) => (
        <section key={g.title}>
          <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-accent">
            {g.title}
          </h2>
          <div className="flex flex-col gap-3">
            {g.fields.map((f) => {
              const v = values[f.key] ?? "";
              const changed = v.trim() !== (defaults[f.key] ?? "").trim();
              return (
                <label key={f.key} className="block">
                  <span className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[#aaa]">{f.label}</span>
                    {changed && (
                      <button
                        type="button"
                        onClick={() => update(f.key, defaults[f.key] ?? "")}
                        className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-[#777] transition-colors hover:text-[#E8FF47]"
                        title="Повернути стандартне значення"
                      >
                        ↺ дефолт
                      </button>
                    )}
                  </span>
                  <input
                    value={v}
                    onChange={(e) => update(f.key, e.target.value)}
                    placeholder={f.placeholder}
                    className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-[#F0F0F0] outline-none placeholder:text-[#555] focus:border-[#E8FF47]/50"
                  />
                  {f.hint && <span className="mt-1 block text-[11px] text-[#666]">{f.hint}</span>}
                </label>
              );
            })}
          </div>
        </section>
      ))}

      <div className="sticky bottom-0 flex items-center gap-3 border-t border-white/10 bg-[#080A0E]/95 py-3 backdrop-blur">
        <button
          type="button"
          onClick={save}
          disabled={status === "saving"}
          className="rounded-lg bg-[#E8FF47] px-5 py-2.5 text-sm font-bold text-[#080A0E] transition-opacity disabled:opacity-40"
        >
          {status === "saving" ? "Збереження…" : "Зберегти"}
        </button>
        {status === "saved" && <span className="text-sm text-[#4ade80]">✓ Збережено</span>}
        {status === "error" && <span className="text-sm text-[#f87171]">⚠ {error}</span>}
      </div>

      <p className="text-[12px] leading-relaxed text-[#666]">
        Поля показують поточні значення. Зберігається лише змінене; «↺ дефолт» або очищення поля
        повертає стандартне значення з коду. Зміни застосовуються на сайті без передеплою.
      </p>
    </div>
  );
}
