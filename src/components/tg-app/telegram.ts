// src/components/tg-app/telegram.ts
// Тонка обгортка над Telegram.WebApp (скрипт telegram-web-app.js підключає app/(tg)/tg/layout.tsx).
// Лише те, що використовує мини-застосунок CRM; кожен виклик переживає старий клієнт Telegram,
// у якому методу ще немає (перевірка версії або try/catch).

type Haptic = {
  impactOccurred: (style: "light" | "medium" | "heavy" | "rigid" | "soft") => void;
  notificationOccurred: (type: "error" | "success" | "warning") => void;
  selectionChanged: () => void;
};

type BackButton = {
  show: () => void;
  hide: () => void;
  onClick: (cb: () => void) => void;
  offClick: (cb: () => void) => void;
};

export type WebApp = {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string }; start_param?: string };
  version: string;
  platform: string;
  isVersionAtLeast: (v: string) => boolean;
  ready: () => void;
  expand: () => void;
  close: () => void;
  setHeaderColor: (c: string) => void;
  setBackgroundColor: (c: string) => void;
  setBottomBarColor?: (c: string) => void;
  disableVerticalSwipes?: () => void;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  showConfirm: (message: string, cb: (ok: boolean) => void) => void;
  openLink: (url: string, opts?: { try_instant_view?: boolean }) => void;
  openTelegramLink: (url: string) => void;
  onEvent: (event: string, cb: () => void) => void;
  offEvent: (event: string, cb: () => void) => void;
  BackButton: BackButton;
  HapticFeedback: Haptic;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}

export const BG = "#09090B";

export function webApp(): WebApp | null {
  if (typeof window === "undefined") return null;
  const wa = window.Telegram?.WebApp;
  return wa && typeof wa.ready === "function" ? wa : null;
}

const atLeast = (wa: WebApp, v: string) => {
  try {
    return wa.isVersionAtLeast(v);
  } catch {
    return false;
  }
};

/** Підготувати вікно: колір шапки під сайт, на весь екран, без закриття свайпом під час прокрутки. */
export function setupWebApp(wa: WebApp): void {
  try {
    wa.ready();
    wa.expand();
    if (atLeast(wa, "6.1")) {
      wa.setHeaderColor(BG);
      wa.setBackgroundColor(BG);
    }
    if (atLeast(wa, "7.10")) wa.setBottomBarColor?.(BG);
    // Без цього прокрутка списку вниз-вгору на iOS згортає застосунок.
    if (atLeast(wa, "7.7")) wa.disableVerticalSwipes?.();
  } catch {
    /* старий клієнт — працюємо з тим, що є */
  }
}

export function haptic(kind: "tap" | "select" | "success" | "error" | "warning"): void {
  const wa = webApp();
  if (!wa || !atLeast(wa, "6.1")) return;
  try {
    if (kind === "tap") wa.HapticFeedback.impactOccurred("light");
    else if (kind === "select") wa.HapticFeedback.selectionChanged();
    else wa.HapticFeedback.notificationOccurred(kind);
  } catch {
    /* ігноруємо */
  }
}

/** Нативне «Так / Скасувати» Telegram; у браузері — звичайний confirm. */
export function confirmDialog(message: string): Promise<boolean> {
  const wa = webApp();
  if (wa && atLeast(wa, "6.2")) {
    return new Promise((resolve) => {
      try {
        wa.showConfirm(message, (ok) => resolve(Boolean(ok)));
      } catch {
        resolve(window.confirm(message));
      }
    });
  }
  return Promise.resolve(window.confirm(message));
}

/** Зовнішнє посилання (сайт, CRM) — у браузері поверх Telegram. */
export function openExternal(url: string): void {
  const wa = webApp();
  if (wa) {
    try {
      wa.openLink(url);
      return;
    } catch {
      /* нижче — запасний варіант */
    }
  }
  window.open(url, "_blank", "noopener");
}

/**
 * Дзвінок або месенджер. ⚠️ НАВІЩО: у WebView Telegram посилання tel:, viber://, whatsapp://
 * часто не відкриваються, а openLink приймає лише https. Тож відкриваємо підписане https-посилання
 * на наш сайт (lib/tg-app/go.ts), і вже браузер телефону перекидає в дзвінок чи застосунок.
 * Поза Telegram (або без посилання) — пряме посилання, як у звичайному браузері.
 */
export function openApp(goUrl: string | null | undefined, fallback: string): void {
  if (goUrl && webApp()) return openExternal(goUrl);
  window.location.href = fallback;
}

/** Посилання t.me — всередині Telegram, без браузера. */
export function openTelegram(url: string): void {
  const wa = webApp();
  if (wa && atLeast(wa, "6.1")) {
    try {
      wa.openTelegramLink(url);
      return;
    } catch {
      /* нижче */
    }
  }
  window.open(url, "_blank", "noopener");
}

/** Кнопка «Назад» у шапці Telegram. Повертає функцію, що прибирає її. */
export function bindBackButton(wa: WebApp | null, onBack: (() => void) | null): () => void {
  if (!wa || !atLeast(wa, "6.1") || !onBack) return () => undefined;
  try {
    wa.BackButton.onClick(onBack);
    wa.BackButton.show();
  } catch {
    return () => undefined;
  }
  return () => {
    try {
      wa.BackButton.offClick(onBack);
      wa.BackButton.hide();
    } catch {
      /* ігноруємо */
    }
  };
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // WebView без доступу до буфера — старий спосіб.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}
