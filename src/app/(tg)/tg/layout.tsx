import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Tektur } from "next/font/google";
import "../../globals.css";

/**
 * ⚠️ КОРЕНЕВИЙ LAYOUT ГРУПИ (tg) — мини-застосунок CRM у Telegram (/tg).
 *
 * Окремо від сайту й адмінки: без шапки, аналітики й PostHog (тут персональні дані клієнтів),
 * лише скрипт Telegram. Доступ перевіряє не сторінка (вона порожня оболонка), а /api/tg/* —
 * за підписом Telegram (lib/tg-app/auth.ts).
 *
 * Tektur — як на сайті й в адмінці: без змінної --font-display клас font-display тихо падає на
 * system-ui (див. коментар у app/(admin)/admin/layout.tsx).
 */
const tektur = Tektur({ subsets: ["latin", "cyrillic"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: "CRM · TT MAX",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#080A0E",
};

export default function TgLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk" className={tektur.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-bg-base font-body text-ink antialiased [-webkit-tap-highlight-color:transparent]">
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        <style>{`
          .tg-pop { animation: tg-pop .18s ease-out; }
          @keyframes tg-pop { from { opacity: 0; transform: translateY(8px) scale(.98); } }
          html, body { overscroll-behavior-y: none; }
        `}</style>
        <div className="mx-auto max-w-[560px]" style={{ paddingBottom: "var(--tg-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))" }}>
          {children}
        </div>
      </body>
    </html>
  );
}
