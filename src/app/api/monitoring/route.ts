// Тунель Sentry: браузер шле сюди події помилок, маршрут пересилає їх у Sentry (config/sentry.ts,
// SENTRY_TUNNEL — чому саме так). Приймає лише події нашого DSN — відкритим проксі не стане;
// cookies й заголовки авторизації не пересилає.
import * as Sentry from "@sentry/nextjs";

export function POST(request: Request) {
  return Sentry.handleTunnelRequest(request);
}
