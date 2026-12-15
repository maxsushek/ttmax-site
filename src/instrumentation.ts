// Хук Next.js: запускається один раз при старті серверного процесу (Node.js або Edge).
import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./sentry.server.config");
  if (process.env.NEXT_RUNTIME === "edge") await import("./sentry.edge.config");
}

// Необроблені помилки серверних компонентів, маршрутів /api і middleware → Sentry.
export const onRequestError = Sentry.captureRequestError;
