// Sentry — помилки коду: браузер (instrumentation-client.ts), сервер і middleware (instrumentation.ts).
// Організація ttmax (регіон EU, de.sentry.io), проєкт ttmax-site.
//
import type * as Sentry from "@sentry/nextjs";

type DataCollection = NonNullable<NonNullable<Parameters<typeof Sentry.init>[0]>["dataCollection"]>;

// DSN публічний за задумом, як токен PostHog: він однаково потрапляє в JS кожного відвідувача і
// дає змогу лише НАДСИЛАТИ події. Змінна оточення — щоб підмінити без правки коду.
export const SENTRY_DSN =
  process.env.NEXT_PUBLIC_SENTRY_DSN ||
  "https://62284afa23523e346f986541d075c714@o4512605915971584.ingest.de.sentry.io/4512605929865296";

/**
 * Тунель: браузер шле події не на *.ingest.de.sentry.io, а на власний маршрут app/api/monitoring.
 *
 * ⚠️ НАВІЩО: блокувальники реклами ріжуть запити до sentry.io — помилки саме в тих, хто їх
 * бачить, губились би (та сама причина, що й у проксі PostHog e.ttmax.com.ua). Свій домен → CSP
 * нового хоста не потребує ('self').
 *
 * Шлях під /api/ — бо middleware їх не чіпає (matcher). Будь-який інший шлях без локалі
 * middleware завертав би 308 на /ua/…, і POST з подією губився б.
 */
export const SENTRY_TUNNEL = "/api/monitoring";

/** Браузер шле помилки лише з бойового домену: прев'ю, localhost і *.vercel.app — ні. */
export const SENTRY_HOSTNAMES: readonly string[] = ["ttmax.com.ua", "www.ttmax.com.ua"];

/**
 * Сервер і middleware — лише бойовий деплой і не під час `next build`.
 *
 * ⚠️ next build запускає instrumentation у воркерах пререндеру: без перевірки фази кожна
 * помилка чи console.error під час збірки (≈1600 сторінок) летіла б у Sentry як бойова.
 */
export const SENTRY_SERVER_ENABLED =
  process.env.VERCEL_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build";

/**
 * Які дані збирати. ⚠️ Без цього блоку SDK v11 збирає ВСЕ: тіла запитів і відповідей, cookies,
 * IP, дані користувача, тексти SQL. А тіло /api/orders і /api/leads — це ім'я, телефон і адреса
 * клієнта; у запитах CRM (/api/tg/*) — пошук за телефоном. Персональні дані клієнтів у сторонні
 * сервіси не передаємо (CLAUDE.md, «Безпека»).
 *
 * Тут — обмежувальна база SDK v10 (документація Sentry, міграція v10 → v11): без тіл, cookies,
 * IP і користувача; із заголовків і параметрів адреси прибрано IP й проксі.
 */
const DENY_IP_HEADERS = ["forwarded", "-ip", "remote-", "via", "-user"];

export const SENTRY_DATA_COLLECTION: DataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { deny: DENY_IP_HEADERS }, response: { deny: DENY_IP_HEADERS } },
  httpBodies: [],
  urlQueryParams: { deny: DENY_IP_HEADERS },
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  graphQL: { document: false, variables: false },
};
