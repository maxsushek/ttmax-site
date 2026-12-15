// Sentry на сервері (Node.js): маршрути /api, рендер сторінок, перегенерація ISR.
// Підключається з instrumentation.ts.
import * as Sentry from "@sentry/nextjs";
import { SENTRY_DATA_COLLECTION, SENTRY_DSN, SENTRY_SERVER_ENABLED, SENTRY_TUNNEL } from "@/config/sentry";

Sentry.init({
  dsn: SENTRY_DSN,
  enabled: SENTRY_SERVER_ENABLED,
  dataCollection: SENTRY_DATA_COLLECTION,
  integrations: [
    // Тунель для браузера: маршрут app/api/monitoring сам відповідає на запити (intercept: false).
    Sentry.serveTunnelIntegration({ intercept: false, path: SENTRY_TUNNEL }),
    /**
     * console.error → помилка в Sentry (і лист-оповіщення).
     *
     * ⚠️ НАВІЩО: маршрути /api ловлять свої збої самі й лише пишуть console.error
     * («[orders] insert error», «[leads] telegram card failed», збої CRM у lib/crm). Такий збій не
     * долітає до onRequestError — відповідь 500/200 вже віддана, — а саме він коштує замовлення.
     * У цих рядках лише коди й тексти помилок, без даних клієнтів: тримати так і надалі.
     */
    Sentry.captureConsoleIntegration({ levels: ["error"] }),
    // console.warn/error → журнал Sentry Logs (контекст поруч із помилкою: розбіжності цін тощо).
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});
