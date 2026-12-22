// src/lib/monitoring/sentry-browser.ts
// Sentry у браузері — ліниво, як PostHog (lib/analytics/posthog.ts): після load і до 4 с у
// вільний час браузера. Помилки до того — у черзі, після завантаження SDK вони йдуть у Sentry.
//
// ⚠️ НАВІЩО (15.12.2026). @sentry/nextjs, підключений як радить документація (Sentry.init прямо в
// instrumentation-client.ts), додав до JS КОЖНОЇ сторінки 37 КБ gzip: «First Load JS shared by
// all» 103 → 140 КБ, головна 132 → 171 КБ — навіть лише з помилками, без трасування. Ліниво
// у спільному JS лишається тільки цей модуль, SDK — окремим чанком після завантаження сторінки.
//
// Чого коштує: помилка, після якої людина пішла раніше, ніж довантажився SDK, у Sentry не дійде
// (у PostHog так само). Падіння першого рендеру й гідратації не губляться: їх тримає черга.
import { SENTRY_DATA_COLLECTION, SENTRY_DSN, SENTRY_HOSTNAMES, SENTRY_TUNNEL } from "@/config/sentry";
import type * as SentrySdkModule from "./sentry-sdk";

type SentrySdk = typeof SentrySdkModule;
type Pending = { error: unknown; caughtBy: string };

/** Більше не накопичуємо: зациклена помилка не має засипати Sentry і квоту. */
const MAX_PENDING = 20;

/**
 * Скрипти розширень браузера: помилку, що виникла в них, не надсилаємо — на сайті її не виправити.
 *
 * ⚠️ НАВІЩО (22.12.2026). Лист «Cannot read properties of undefined (reading 'M_ID')» з кадрами
 * app:///executors/200.js — файлу з таким шляхом на сайті немає. @sentry/nextjs замінює в адресі
 * кадру будь-який origin на app://, тож chrome-extension://<id>/… виглядає як наш файл, і фільтр
 * розширень на боці Sentry його не впізнає. denyUrls спрацьовує до цієї заміни (EventFilters —
 * перша з інтеграцій) і дивиться на кадр, де помилка виникла: наші помилки лишаються.
 * webkit-masked-url — так Safari ховає адреси розширень.
 */
const EXTENSION_URLS = [/^(?:chrome|moz|ms-browser|safari|safari-web)-extension:/, /^webkit-masked-url:/];

let state: "idle" | "loading" | "ready" | "off" = "idle";
let sdk: SentrySdk | null = null;
const pending: Pending[] = [];

function send(s: SentrySdk, error: unknown, caughtBy: string): void {
  s.captureException(error, { tags: { caught_by: caughtBy } });
}

/** Надіслати помилку в Sentry: одразу, якщо SDK уже є, інакше — у чергу до його завантаження. */
export function reportToSentry(error: unknown, caughtBy: string): void {
  if (state === "off") return;
  if (sdk) return send(sdk, error, caughtBy);
  if (pending.length < MAX_PENDING) pending.push({ error, caughtBy });
}

const onError = (e: ErrorEvent) => {
  // Без об'єкта помилки («Script error.» з чужого домену) причини не видно — не беремо.
  if (e.error != null) reportToSentry(e.error, "early_error");
};
const onRejection = (e: PromiseRejectionEvent) => {
  if (e.reason != null) reportToSentry(e.reason, "early_unhandledrejection");
};

/** Запуск: викликає instrumentation-client.ts до гідратації, на кожній сторінці. */
export function startSentry(): void {
  if (state !== "idle") return;
  if (!SENTRY_HOSTNAMES.includes(window.location.hostname)) {
    state = "off";
    return;
  }

  // Що впало ще до цього модуля — з ранньої черги lib/analytics/early-errors.ts (інлайн-скрипт у
  // layout сайту). Лише копія: саму чергу забирає PostHog.
  for (const [error, kind] of window.__ttmaxErrors ?? []) {
    reportToSentry(error, kind === "error" ? "early_error" : "early_unhandledrejection");
  }
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);

  const load = () => {
    state = "loading";
    import("./sentry-sdk")
      .then((s) => {
        s.init({
          dsn: SENTRY_DSN,
          tunnel: SENTRY_TUNNEL,
          // Тунель на нашому домені: без цього браузер додавав би до кожної події cookies сайту
          // (зокрема сесію адмінки). Маршрут їх не пересилає, але краще не надсилати зовсім.
          transportOptions: { fetchOptions: { credentials: "omit" } },
          dataCollection: SENTRY_DATA_COLLECTION,
          denyUrls: EXTENSION_URLS,
          // ⚠️ Без обліку сеансів (release health): він шле подію на КОЖЕН перегляд сторінки, а
          // через тунель це виклик функції Vercel на перегляд. Нам потрібні лише помилки.
          integrations: (defaults) => defaults.filter((i) => i.name !== "BrowserSession"),
        });
        // Далі помилки ловить сам SDK — свої перехоплювачі знімаємо, щоб не було дублів.
        window.removeEventListener("error", onError);
        window.removeEventListener("unhandledrejection", onRejection);
        sdk = s;
        state = "ready";
        for (const p of pending.splice(0)) send(s, p.error, p.caughtBy);
      })
      .catch(() => {
        // Чанк не завантажився (обрив мережі, застаріла викладка) — сайт працює і без Sentry.
        state = "off";
        pending.length = 0;
        window.removeEventListener("error", onError);
        window.removeEventListener("unhandledrejection", onRejection);
      });
  };

  const whenIdle = () => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(load, { timeout: 4000 });
    } else {
      setTimeout(load, 1500);
    }
  };

  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
}
