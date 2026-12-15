"use client";

// Межа помилок сайту: сторінка впала під час рендеру, а шапка, підвал і кошик (layout) цілі.
//
// ⚠️ НАВІЩО (01.12.2026). Без цього файлу помилку рендеру ловила вбудована межа Next: замість
// сторінки — білий аркуш «Application error: a client-side exception has occurred». А помилку,
// яку спіймала межа, React лише пише в консоль: ні window.onerror, ні PostHog її не бачать.
// Тому надсилаємо її самі (caught_by = error_boundary) і даємо людині вихід: оновити сторінку
// або подзвонити. Падіння самого layout ловить app/global-error.tsx.
// Застарілий чанк після нової викладки — не екран помилки, а одне автоперезавантаження
// (lib/analytics/chunk-reload.ts).
// Sentry — лише браузерні помилки: серверну (з digest) він уже отримав з onRequestError
// (src/instrumentation.ts) з повним стеком, а тут прийшла б її знеособлена копія.
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { reportToSentry } from "@/lib/monitoring/sentry-browser";
import { useCart } from "@/components/cart/CartProvider";
import { isChunkLoadError, reloadForStaleChunk } from "@/lib/analytics/chunk-reload";
import { phCaptureException } from "@/lib/analytics/posthog";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";

const UI: Record<
  Locale,
  { title: string; text: string; reload: string; home: string; phone: string; reloading: string }
> = {
  ua: {
    title: "Щось пішло не так",
    text: "Сторінка не відкрилась через помилку. Оновіть її або зателефонуйте — допоможемо з вибором і замовленням.",
    reload: "Оновити сторінку",
    home: "На головну",
    phone: "Телефон магазину:",
    reloading: "Оновлюємо сторінку…",
  },
  ru: {
    title: "Что-то пошло не так",
    text: "Страница не открылась из-за ошибки. Обновите её или позвоните — поможем с выбором и заказом.",
    reload: "Обновить страницу",
    home: "На главную",
    phone: "Телефон магазина:",
    reloading: "Обновляем страницу…",
  },
};

export default function SiteError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams<{ locale?: string }>();
  const locale: Locale = params?.locale && isLocale(params.locale) ? params.locale : defaultLocale;
  const t = UI[locale];
  // Телефон — з налаштувань (/admin → контакти), як у підвалі: CartProvider живе в layout.
  // ⚠️ Без trackEvent: межа — окремий чанк на кожній сторінці, а events.ts тягне за собою
  // GTM, Pixel і Google Ads (+2,5 КБ). Падіння й так видно з $exception.
  const { shopPhone, shopPhoneDisplay } = useCart();
  // Поки йде автоперезавантаження — без екрана помилки, щоб він не блимнув перед свіжою сторінкою.
  const [reloading, setReloading] = useState(() => isChunkLoadError(error));

  useEffect(() => {
    if (isChunkLoadError(error) && reloadForStaleChunk(error)) return;
    setReloading(false);
    if (!error.digest) reportToSentry(error, "error_boundary");
    // digest — ідентифікатор серверної помилки: за ним її видно в логах Vercel.
    phCaptureException(error, {
      caught_by: "error_boundary",
      ...(error.digest ? { digest: error.digest } : {}),
    });
  }, [error]);

  if (reloading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center px-6 py-24 text-center">
        <p className="font-body text-base text-ink-muted">{t.reloading}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-6 py-24 text-center">
      <h1 className="mb-3 font-display text-2xl font-black uppercase tracking-tight sm:text-3xl">
        {t.title}
      </h1>
      <p className="mb-8 max-w-md font-body text-base text-ink-muted">{t.text}</p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {/* Повне перезавантаження, а не reset(): після нового деплою стара сторінка падає на
            відсутніх чанках, і лише свіжий HTML це лікує. */}
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-accent px-6 font-display text-sm font-bold uppercase tracking-[0.08em] text-bg-base transition-colors hover:bg-accent/90"
        >
          {t.reload}
        </button>
        <a
          href={`/${locale}`}
          className="inline-flex h-11 items-center justify-center rounded-xl border border-border-strong px-6 font-display text-sm font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:border-border hover:bg-bg-elevated"
        >
          {t.home}
        </a>
      </div>

      <p className="mt-8 font-body text-sm text-ink-muted">
        {t.phone}{" "}
        <a
          href={`tel:${shopPhone}`}
          className="whitespace-nowrap font-semibold text-ink underline decoration-white/30 underline-offset-[3px]"
        >
          {shopPhoneDisplay}
        </a>
      </p>
    </div>
  );
}
