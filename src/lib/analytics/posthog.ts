// src/lib/analytics/posthog.ts
// PostHog у браузері: ліниве завантаження + черга подій до готовності.
//
// ⚠️ НАВІЩО ЛІНИВО: posthog-js — ~340 КБ коду (~107 КБ gzip). Підключений звичайним import,
// він потрапив би в основний бандл кожної сторінки й погіршив PageSpeed (LCP/TBT), за який
// ми окремо боролись (див. inlineCss у next.config.ts). Тому бібліотека вантажиться окремим
// чанком ПІСЛЯ load, у вільний час браузера. Події, що трапились раніше (view_item на картці),
// чекають у черзі й ідуть зі своїм справжнім часом.
//
// Тут немає статичного import "posthog-js" — лише тип. Не додавати: інакше вся бібліотека
// знову опиниться в бандлі кожного компонента, що викликає trackEvent.
import type { CaptureResult, PostHog } from "posthog-js";
import {
  INTERNAL_COOKIE,
  INTERNAL_FLAG,
  markInternalBrowser,
  POSTHOG_API_HOST,
  POSTHOG_HOSTNAMES,
  POSTHOG_TOKEN,
  POSTHOG_UI_HOST,
} from "@/config/posthog";
import { takeChunkReload } from "./chunk-reload";
import { takeEarlyErrors } from "./early-errors";

type Job = (ph: PostHog) => void;

let instance: PostHog | null = null;
let state: "idle" | "loading" | "ready" | "off" = "idle";
const queue: Job[] = [];
const MAX_QUEUE = 100;
let firstPageviewDated = false;

/**
 * Запис сеансів стартує лише після першої дії відвідувача (дотик, клік, клавіша, прокрутка).
 *
 * ⚠️ НАВІЩО (17.11.2026). Старт запису — це повний знімок DOM: на телефоні задача 80–90 мс
 * одразу після завантаження сторінки. PageSpeed рахував її в Total Blocking Time (разом з
 * ініціалізацією бібліотеки PostHog давав близько половини показника, і той «стрибав» між
 * запусками). Запис візиту, де людина нічого не зробила, майже нічого не показує, тож втрата
 * мінімальна; перегляди сторінок і події рахуються як раніше. Побічний плюс — боти й
 * перевірки, які не взаємодіють зі сторінкою, не витрачають квоту записів.
 *
 * Слухачі ставимо одразу в initPosthog, а не після завантаження бібліотеки: вона вантажиться
 * ліниво, і людина встигає прокрутити сторінку раніше.
 */
const INTERACTION_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
let interacted = false;
let onInteraction: (() => void) | null = null;

function watchFirstInteraction(): void {
  const handler = () => {
    interacted = true;
    for (const type of INTERACTION_EVENTS) window.removeEventListener(type, handler, true);
    onInteraction?.();
  };
  for (const type of INTERACTION_EVENTS) {
    window.addEventListener(type, handler, { capture: true, passive: true });
  }
}

/** Старт запису — у вільний час браузера, щоб знімок DOM не гальмував саму дію людини. */
function startRecordingSoon(ph: PostHog): void {
  const go = () => {
    try {
      ph.startSessionRecording();
    } catch {
      /* запис — не критична частина: сайт і події працюють і без нього */
    }
  };
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(go, { timeout: 2000 });
  } else {
    setTimeout(go, 300);
  }
}

function enabledHere(): boolean {
  if (typeof window === "undefined" || !POSTHOG_TOKEN) return false;
  return POSTHOG_HOSTNAMES.includes(window.location.hostname);
}

function isInternal(): boolean {
  // ?ttmax_internal=1 — позначити пристрій без входу в адмінку (напр. телефон власника).
  if (new URLSearchParams(window.location.search).get(INTERNAL_COOKIE) === "1")
    markInternalBrowser();
  const hasCookie = document.cookie.split("; ").includes(`${INTERNAL_COOKIE}=1`);
  let flagged = hasCookie;
  try {
    flagged = flagged || window.localStorage.getItem(INTERNAL_FLAG) === "1";
  } catch {
    /* приватний режим */
  }
  // Браузери, позначені до появи cookie, отримують її тут — інакше серверні події без internal.
  if (flagged && !hasCookie) markInternalBrowser();
  return flagged;
}

function withPosthog(job: Job): void {
  if (state === "off") return;
  if (state === "idle" && !enabledHere()) {
    state = "off";
    return;
  }
  if (instance) {
    job(instance);
    return;
  }
  if (queue.length < MAX_QUEUE) queue.push(job);
}

/** Подія в PostHog. До завантаження бібліотеки — у черзі, з часом виклику. */
export function phCapture(event: string, properties: Record<string, unknown> = {}): void {
  const at = new Date();
  withPosthog((ph) => {
    ph.capture(event, properties, { timestamp: at });
  });
}

/**
 * Помилка в PostHog ($exception). Для меж помилок (error.tsx, global-error.tsx): помилку, яку
 * спіймала межа, React лише пише в консоль, тож ні window.onerror, ні перехоплювач PostHog її
 * не бачать. До завантаження бібліотеки — у черзі, з часом виклику.
 */
export function phCaptureException(error: unknown, properties: Record<string, unknown> = {}): void {
  const at = Date.now();
  withPosthog((ph) => sendException(ph, error, properties, at));
}

/**
 * Справжній час помилки з черги. sendExceptionEvent не приймає часу (ставить час відправки),
 * тож час їде службовою властивістю, а before_send переносить його в timestamp і прибирає.
 */
const ERROR_AT_PROP = "ttmax_error_at";

/** handled: false — код сайту цю помилку не обробив, людина побачила збій. */
function sendException(
  ph: PostHog,
  error: unknown,
  properties: Record<string, unknown>,
  at: number,
): void {
  const exceptions = ph.exceptions;
  if (!exceptions) return;
  try {
    // sendExceptionEvent, а не capture("$exception"): там фільтри PostHog — розширення браузера,
    // вбудовані скрипти браузерів, власні помилки бібліотеки, правила приглушення з налаштувань.
    exceptions.sendExceptionEvent({
      ...exceptions.buildProperties(error, { handled: false }),
      ...properties,
      [ERROR_AT_PROP]: at,
    });
  } catch {
    // ⚠️ Не пробрасувати: виклик іде і з init (виняток там вимкнув би PostHog на всю сторінку),
    // і з меж помилок (новий виняток там — друге падіння).
  }
}

/**
 * Відомий шум, який не є помилкою сайту. Розширення браузера, вбудовані скрипти браузерів і
 * помилки самого PostHog бібліотека відкидає сама (sendExceptionEvent); тут — решта.
 */
const NOISE_MESSAGES: readonly RegExp[] = [
  // Попередження браузера про цикл ResizeObserver: не помилка коду, на роботу сторінки не впливає.
  /ResizeObserver loop/i,
  // Помилка в чужому скрипті без CORS: браузер ховає і текст, і рядок — діяти нема з чим.
  /^Script error\.?$/i,
  // Сканер посилань Outlook (Safe Links) відкриває сторінку й падає у власному коді.
  /Object Not Found Matching Id/i,
  // Скрипти, які вбудовані браузери застосунків (Facebook / Instagram, Google, Edge на iOS)
  // підкладають у кожну сторінку. WebViewJavascriptBridge — міст JS гібридних застосунків
  // на Android/iOS (06.12.2026: Android, перехід із ChatGPT); у коді сайту його немає.
  /_AutofillCallbackHandler|Can't find variable: gmo|instantSearchSDKJSBridge|WebViewJavascriptBridge/,
];

type ExceptionEntry = { value?: unknown; stacktrace?: { frames?: Array<{ filename?: unknown }> } };

function isNoiseException(properties: Record<string, unknown>): boolean {
  const list = properties.$exception_list;
  if (!Array.isArray(list) || list.length === 0) return false;
  const entries = list as ExceptionEntry[];
  const message = typeof entries[0]?.value === "string" ? entries[0].value : "";
  if (NOISE_MESSAGES.some((re) => re.test(message))) return true;
  // У стеку лише чужі адреси (GTM, Meta Pixel, Google Ads…) — помилка не в коді сайту.
  // Немає стеку зовсім — лишаємо: це може бути й наша помилка.
  const urls = entries
    .flatMap((e) => e.stacktrace?.frames ?? [])
    .map((f) => f.filename)
    .filter((f): f is string => typeof f === "string" && /^https?:\/\//.test(f));
  return urls.length > 0 && !urls.some((f) => f.startsWith(window.location.origin));
}

/** $exception перед відправкою: шум — геть, час із черги — у timestamp. */
function prepareException(event: CaptureResult): CaptureResult | null {
  if (isNoiseException(event.properties)) return null;
  const at = event.properties[ERROR_AT_PROP];
  if (typeof at === "number") event.timestamp = new Date(at);
  delete event.properties[ERROR_AT_PROP];
  return event;
}

/**
 * Значення фіча-флагу, щойно PostHog його завантажить. Колбек отримує `undefined`, якщо флагу
 * немає або PostHog вимкнений (localhost, прев'ю, блокувальник) — тоді компонент лишає дефолт.
 * Використання як «вимикача»: показувати за замовчуванням, ховати лише на явне `false`.
 */
export function phFeatureFlag(key: string, cb: (enabled: boolean | undefined) => void): void {
  withPosthog((ph) => {
    ph.onFeatureFlags(() => cb(ph.isFeatureEnabled(key)));
  });
}

/**
 * Запуск (AnalyticsProvider, один раз на вкладку). Адмінка — окремий кореневий layout без
 * AnalyticsProvider, тож туди PostHog не потрапляє взагалі.
 */
export function initPosthog(): void {
  if (state !== "idle") return;
  if (!enabledHere()) {
    state = "off";
    queue.length = 0;
    return;
  }
  state = "loading";
  watchFirstInteraction();

  // Сторінку щойно перезавантажила межа помилок через застарілий чанк (chunk-reload.ts):
  // звіт іде звідси, бо черга старої сторінки згоріла разом з нею.
  const reload = takeChunkReload();
  if (reload) {
    phCapture("chunk_reload", {
      from_path: reload.path,
      error_message: reload.message,
      reload_ms: Date.now() - reload.at,
    });
  }

  const start = () => {
    import("posthog-js")
      .then(({ default: posthog }) => {
        posthog.init(POSTHOG_TOKEN, {
          api_host: POSTHOG_API_HOST,
          ui_host: POSTHOG_UI_HOST,
          defaults: "2026-08-30",
          // Нікого не ідентифікуємо (немає акаунтів) — усі події анонімні, профілів людей не
          // створюємо. Імені й телефону в PostHog немає і бути не повинно.
          person_profiles: "identified_only",
          // Помилки JS після завантаження ловить PostHog (window.onerror). Ті, що сталися раніше,
          // збирає ранній перехоплювач (early-errors.ts) — їх надсилаємо нижче, після init.
          capture_exceptions: true,
          // Опитувань не використовуємо — не тягнемо surveys.js на кожну сторінку.
          disable_surveys: true,
          // Запис сеансів вмикаємо самі після першої дії відвідувача — див. INTERACTION_EVENTS.
          disable_session_recording: true,
          before_send: (event) => {
            // ⚠️ Перший $pageview бібліотека пише в момент ліниво відкладеного init — уже ПІСЛЯ
            // подій сторінки з черги (view_item тощо, з їхнім справжнім часом). Тоді у воронках
            // «перегляд сторінки → дія» вхідна сторінка ламала б порядок кроків. Ставимо йому час
            // відкриття сторінки — саме тоді перегляд і стався.
            if (event && event.event === "$pageview" && !firstPageviewDated) {
              firstPageviewDated = true;
              event.timestamp = new Date(performance.timeOrigin);
            }
            if (event && event.event === "$exception") return prepareException(event);
            return event;
          },
          session_recording: {
            // Усе, що людина вводить (ім'я, телефон, місто, відділення, текст відгуку), у записі
            // зірочками. .ph-mask — текст на екрані, у якому видно введене (підсумок доставки,
            // телефон на екрані «Замовлення оформлено»).
            // ⚠️ .ph-mask діє ЛИШЕ на запис сеансу. Автозахоплення кліків збирає текст елемента
            // окремо, тож такому тексту потрібен ще й клас ph-no-capture (див. CheckoutForm).
            maskAllInputs: true,
            maskTextSelector: ".ph-mask",
          },
        });
        if (isInternal()) posthog.register({ internal: true });
        // Помилки, що сталися до завантаження PostHog (гідратація, перший рендер), — з їхнім
        // справжнім часом. Далі черга закрита: помилки ловить сам PostHog (capture_exceptions).
        // ⚠️ Між init і стартом перехоплювача PostHog (він довантажує exception-autocapture.js,
        // ~0,2 с) помилку не побачить ніхто. Вікно коротке й припадає на простій браузера.
        for (const [error, kind, at] of takeEarlyErrors()) {
          sendException(posthog, error, { caught_by: "early_listener", error_event: kind }, at);
        }
        if (interacted) startRecordingSoon(posthog);
        else onInteraction = () => startRecordingSoon(posthog);
        instance = posthog;
        state = "ready";
        for (const job of queue.splice(0)) {
          try {
            job(posthog);
          } catch {
            /* одна подія не має зупиняти решту */
          }
        }
      })
      .catch(() => {
        // Чанк не завантажився (блокувальник, обрив мережі) — сайт працює як і без PostHog.
        state = "off";
        queue.length = 0;
      });
  };

  const whenIdle = () => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(start, { timeout: 4000 });
    } else {
      setTimeout(start, 1500);
    }
  };

  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
}
