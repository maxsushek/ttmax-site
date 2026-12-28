"use client";

import { useEffect, useState, type ComponentType } from "react";
import { usePathname } from "next/navigation";
import { isHolidaySeason } from "./season";

/**
 * Святковий декор: сніг, ялинові гілки, іграшки. Тут лише «вмикач», сама сцена — окремий чанк.
 *
 * ⚠️ НАВІЩО перевірка дати в браузері: сторінки статичні (revalidate = false), дата зі збірки
 * застигла б у HTML, і декор висів би до наступного деплою. Поза сезоном чанк не вантажиться.
 *
 * Як прибрати назовсім: видалити теку components/holiday і <HolidayDecor /> з імпортом
 * у (site)/[locale]/layout.tsx. Тимчасово — HOLIDAY_ENABLED у season.ts.
 *
 * Сцена приходить після завантаження сторінки, тому не впливає на LCP і не потрапляє в HTML.
 */
export function HolidayDecor() {
  const pathname = usePathname() ?? "";
  const [Scene, setScene] = useState<ComponentType<{ home: boolean }> | null>(null);

  useEffect(() => {
    if (!isHolidaySeason(new Date())) return;
    let cancelled = false;
    let timer: number | undefined;
    const load = () => {
      timer = window.setTimeout(() => {
        import("./HolidayScene")
          .then((m) => {
            if (!cancelled) setScene(() => m.HolidayScene);
          })
          // Декор необовʼязковий: не завантажився — сторінка працює без нього.
          .catch(() => {});
      }, 300);
    };
    if (document.readyState === "complete") load();
    else window.addEventListener("load", load, { once: true });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("load", load);
    };
  }, []);

  if (!Scene) return null;
  return <Scene home={/^\/[a-z]{2}\/?$/.test(pathname)} />;
}
