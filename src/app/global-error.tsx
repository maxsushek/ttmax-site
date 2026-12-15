"use client";

// Межа помилок над кореневим layout: впав сам layout (шапка, кошик, підвал) або вся сторінка
// під час гідратації. Замінює весь документ, тому має власні <html> і <body>.
//
// ⚠️ НАВІЩО (01.12.2026). Без файлу Next показував білий аркуш «Application error: a client-side
// exception has occurred», а PostHog про падіння не знав: його запускає AnalyticsProvider у
// layout, який у такому разі так і не з'являється. Тому тут запускаємо PostHog самі й
// надсилаємо помилку (caught_by = global_error).
//
// ⚠️ СТИЛІ ВЛАСНІ, БЕЗ import globals.css — причина та сама, що в app/not-found.tsx: межу Next
// вкладає в RSC-payload кожної сторінки, і import дублював би весь Tailwind у кожному payload.
// Токени — вручну з globals.css: bg-base #080A0E, ink #F0F0F0, ink-muted #9AA0A6, accent #D9FF3D.
//
// Телефон — фолбек коду (siteConfig): налаштування з адмінки сюди не дістати, layout уже впав.
// Адмінка (/admin) теж під цією межею, але PostHog там не вмикаємо: аналітики в адмінці немає.
//
// Sentry — і для адмінки: це помилки коду, а не аналітика. Лише браузерні: серверну помилку
// (з digest) Sentry уже отримав з onRequestError (src/instrumentation.ts) з повним стеком.
import { useEffect, useState } from "react";
import { reportToSentry } from "@/lib/monitoring/sentry-browser";
import { isChunkLoadError, reloadForStaleChunk } from "@/lib/analytics/chunk-reload";
import { initPosthog, phCaptureException } from "@/lib/analytics/posthog";
import { siteConfig } from "@/config/site";

const TEXT = {
  ua: {
    title: "Щось пішло не так",
    text: "Сторінка не відкрилась через помилку. Оновіть її або зателефонуйте нам:",
    reload: "Оновити сторінку",
  },
  ru: {
    title: "Что-то пошло не так",
    text: "Страница не открылась из-за ошибки. Обновите её или позвоните нам:",
    reload: "Обновить страницу",
  },
} as const;

const CSS = `
  .ge-root{min-height:100vh;margin:0;display:flex;flex-direction:column;align-items:center;
    justify-content:center;gap:16px;padding:96px 24px;text-align:center;
    background:#080A0E;color:#F0F0F0;
    font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  .ge-title{margin:0;font-size:24px;font-weight:900;text-transform:uppercase;letter-spacing:-.01em}
  .ge-text{margin:0;max-width:28rem;font-size:16px;line-height:1.6;color:#9AA0A6}
  .ge-phone{color:#F0F0F0;font-weight:700;white-space:nowrap}
  .ge-btn{margin-top:16px;height:44px;padding:0 24px;border:0;border-radius:12px;
    background:#D9FF3D;color:#080A0E;font-size:14px;font-weight:700;
    text-transform:uppercase;letter-spacing:.08em;cursor:pointer}
`;

const isPath = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // Локаль — з адреси після монтування: params тут немає, а на сервері window недоступний.
  const [lang, setLang] = useState<keyof typeof TEXT>("ua");

  useEffect(() => {
    const path = window.location.pathname;
    if (isPath(path, "/ru")) setLang("ru");
    const admin = isPath(path, "/admin");
    // Застарілий чанк після нової викладки — одне автоперезавантаження (chunk-reload.ts).
    if (!admin && isChunkLoadError(error) && reloadForStaleChunk(error)) return;
    if (!error.digest) reportToSentry(error, "global_error");
    if (admin) return;
    phCaptureException(error, {
      caught_by: "global_error",
      ...(error.digest ? { digest: error.digest } : {}),
    });
    initPosthog();
  }, [error]);

  const t = TEXT[lang];
  return (
    <html lang={lang === "ru" ? "ru" : "uk"}>
      <body className="ge-root">
        <style>{CSS}</style>
        <h1 className="ge-title">{t.title}</h1>
        <p className="ge-text">
          {t.text}{" "}
          <a href={`tel:${siteConfig.phone}`} className="ge-phone">
            {siteConfig.phoneDisplay}
          </a>
        </p>
        {/* Повне перезавантаження: після нового деплою лікує лише свіжий HTML. */}
        <button type="button" className="ge-btn" onClick={() => window.location.reload()}>
          {t.reload}
        </button>
      </body>
    </html>
  );
}
