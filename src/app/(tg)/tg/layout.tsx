import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Manrope } from "next/font/google";
import "../../globals.css";
import "./tg.css";

/**
 * ⚠️ КОРЕНЕВИЙ LAYOUT ГРУПИ (tg) — мини-застосунок CRM у Telegram (/tg).
 *
 * Окремо від сайту й адмінки: без шапки, аналітики й PostHog (тут персональні дані клієнтів),
 * лише скрипт Telegram. Доступ перевіряє не сторінка (вона порожня оболонка), а /api/tg/* —
 * за підписом Telegram (lib/tg-app/auth.ts).
 *
 * Стиль — візитка TT-MAX (tg.css): матовий чорний, рожевий акцент, Manrope з розрядкою.
 * Шрифт лише тут: на сайт і в адмінку він не потрапляє.
 */
const manrope = Manrope({ subsets: ["latin", "cyrillic"], display: "swap", variable: "--font-tg" });

export const metadata: Metadata = {
  title: "CRM · TT-MAX",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#09090B",
};

export default function TgLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk" className={manrope.variable} suppressHydrationWarning>
      <body
        className="tg-paper min-h-screen text-[#F5F5F7] antialiased [-webkit-tap-highlight-color:transparent]"
        style={{ fontFamily: "var(--font-tg), system-ui, sans-serif" }}
      >
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        <div
          className="mx-auto max-w-[560px]"
          style={{ paddingBottom: "var(--tg-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))" }}
        >
          {children}
        </div>
      </body>
    </html>
  );
}
