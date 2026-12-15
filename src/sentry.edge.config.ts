// Sentry у середовищі Edge (src/middleware.ts): лише помилки, без трасування.
//
// ⚠️ Middleware виконується на КОЖЕН запит сторінки, зокрема ботів, тож нічого зайвого тут не
// вмикаємо. Обгортку middleware збіркою теж вимкнено (webpack.autoInstrumentMiddleware у
// next.config.ts): помилки middleware ловить onRequestError з instrumentation.ts.
import * as Sentry from "@sentry/nextjs";
import { SENTRY_DATA_COLLECTION, SENTRY_DSN, SENTRY_SERVER_ENABLED } from "@/config/sentry";

Sentry.init({
  dsn: SENTRY_DSN,
  enabled: SENTRY_SERVER_ENABLED,
  dataCollection: SENTRY_DATA_COLLECTION,
});
