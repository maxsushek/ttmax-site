// src/lib/analytics/early-errors.ts
// Ранній перехоплювач помилок JS: черга до завантаження PostHog.
//
// ⚠️ НАВІЩО (01.12.2026). posthog-js вантажиться ліниво (posthog.ts): після load і до 4 с у
// вільний час браузера. Його перехоплювач (capture_exceptions) вмикається лише тоді. Усе, що
// падало раніше (помилки гідратації, падіння першого рендеру з «Application error», збої
// скриптів під час завантаження), не потрапляло нікуди: за всю історію проєкту в PostHog не
// було жодного $exception, хоча після завантаження перехоплення працює (перевірено 01.12).
//
// Скрипт стоїть першим у <body> кореневого layout сайту, раніше за будь-який код Next і React,
// і складає помилки в чергу. posthog.ts після init забирає чергу (takeEarlyErrors) і надсилає
// кожну помилку з її справжнім часом, а черга закривається: далі помилки ловить сам PostHog.
//
// Звичайний рядок, а не next/script: beforeInteractive-скрипти Next виконує лише у своєму
// завантажувачі, а цей має спрацювати під час розбору HTML. ES5 — без стрілок і let: старі
// Safari теж мають його виконати. Помилка без об'єкта (крос-доменний «Script error.», цикл
// ResizeObserver) нічого не каже про причину — її не беремо. Більше 10 — не беремо: зациклена
// помилка не має засипати аналітику.
export const EARLY_ERRORS_SCRIPT =
  "(function(w){if(w.__ttmaxErrors)return;var q=w.__ttmaxErrors=[];" +
  "function add(x,k){if(x==null||q.closed||q.length>=10)return;q.push([x,k,Date.now()])}" +
  'w.addEventListener("error",function(e){add(e.error,"error")});' +
  'w.addEventListener("unhandledrejection",function(e){add(e.reason,"unhandledrejection")})' +
  "})(window)";

export type EarlyErrorKind = "error" | "unhandledrejection";
type EarlyError = [error: unknown, kind: EarlyErrorKind, at: number];
type EarlyErrorQueue = EarlyError[] & { closed?: boolean };

declare global {
  interface Window {
    __ttmaxErrors?: EarlyErrorQueue;
  }
}

/** Забрати накопичені помилки й закрити чергу: далі помилки ловить PostHog. */
export function takeEarlyErrors(): EarlyError[] {
  const q = typeof window === "undefined" ? undefined : window.__ttmaxErrors;
  if (!q) return [];
  q.closed = true;
  return q.splice(0);
}
