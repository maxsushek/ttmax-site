// src/lib/analytics/chunk-reload.ts
// Застаріла вкладка після нової викладки: межа помилок сама перезавантажує сторінку один раз
// замість екрана «Щось пішло не так».
//
// ⚠️ НАВІЩО (08.12.2026). Відвідувач на iPhone повернувся до вкладки, яку браузер тримав
// з викладки 01.12. Сторінці знадобився чанк JS тієї викладки, а на сервері його вже немає
// (404) — ChunkLoadError, межа error.tsx, екран помилки. Людина натиснула «Оновити сторінку»
// й пішла далі, але могла й закрити вкладку. Skew Protection Vercel тут не рятує: сторінці
// тиждень. Лікує лише свіжий HTML, тому перезавантажуємо самі — не частіше разу на хвилину,
// щоб зламана викладка не дала нескінченного циклу.
//
// Подія в PostHog із самої межі загубилась би: бібліотека вантажиться ліниво, а
// перезавантаження скидає чергу. Тому межа лишає мітку в sessionStorage, а initPosthog на
// свіжій сторінці надсилає chunk_reload. $exception (і лист-оповіщення) — лише якщо сторінка
// впала знову, уже після перезавантаження.

const KEY = "ttmax:chunk-reload";
/** Друге падіння за цей час — уже не застаріла вкладка: показуємо екран помилки. */
const RETRY_AFTER_MS = 60_000;

type ReloadMark = { at: number; path: string; message: string; reported?: boolean };

/** Не завантажився чанк JS або CSS (webpack, Turbopack, нативний import()). */
export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "ChunkLoadError") return true;
  return /Loading (CSS )?chunk \S+ failed|Failed to load chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
    error.message,
  );
}

/** Кидає, якщо sessionStorage недоступний — ловлять ті, хто викликає. */
function readMark(): ReloadMark | null {
  const raw = window.sessionStorage.getItem(KEY);
  if (!raw) return null;
  try {
    const mark = JSON.parse(raw) as ReloadMark;
    return typeof mark?.at === "number" ? mark : null;
  } catch {
    return null;
  }
}

/**
 * Перезавантажити сторінку через застарілий чанк. false — не перезавантажуємо (щойно вже
 * пробували або sessionStorage недоступний): тоді межа показує екран помилки й шле $exception.
 */
export function reloadForStaleChunk(error: Error): boolean {
  try {
    const prev = readMark();
    if (prev && Date.now() - prev.at < RETRY_AFTER_MS) return false;
    const mark: ReloadMark = {
      at: Date.now(),
      path: window.location.pathname,
      message: error.message.slice(0, 300),
    };
    window.sessionStorage.setItem(KEY, JSON.stringify(mark));
  } catch {
    // Без sessionStorage не відрізнити першу спробу від циклу — не ризикуємо.
    return false;
  }
  window.location.reload();
  return true;
}

/** Для initPosthog: мітка автоперезавантаження, ще не надіслана в PostHog (один раз). */
export function takeChunkReload(): ReloadMark | null {
  try {
    const mark = readMark();
    if (!mark || mark.reported) return null;
    // Мітку не видаляємо: за її часом межа розпізнає цикл. Лише позначаємо надісланою.
    window.sessionStorage.setItem(KEY, JSON.stringify({ ...mark, reported: true }));
    return mark;
  } catch {
    return null;
  }
}
