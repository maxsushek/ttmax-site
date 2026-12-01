// src/lib/analytics/request-failure.ts
// Причина збою відправки форми — для подій lead_failed (і подібних). Без даних людини:
// лише статус відповіді, тип мережевої помилки й назви полів, яких не прийняв сервер.

/** Сервер відповів помилкою. fields — назви полів, що не пройшли перевірку (лише для 400). */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly fields?: string,
  ) {
    super(`HTTP ${status}`);
    this.name = "HttpError";
  }
}

/**
 * HttpError з відповіді. На 400 «Validation failed» /api/leads і /api/orders кладуть у
 * details.fieldErrors назви полів (zod flatten) — беремо лише назви, без повідомлень і значень.
 */
export async function httpError(res: Response): Promise<HttpError> {
  let fields: string | undefined;
  if (res.status === 400) {
    try {
      const body = (await res.json()) as { details?: { fieldErrors?: Record<string, unknown> } };
      const names = Object.keys(body?.details?.fieldErrors ?? {});
      if (names.length) fields = names.join(",").slice(0, 100);
    } catch {
      /* тіло не JSON — лишаємо лише статус */
    }
  }
  return new HttpError(res.status, fields);
}

/**
 * reason: «HTTP 400» / «HTTP 429» / «HTTP 500»…; offline — браузер без мережі; network — запит не
 * дійшов (fetch: «Failed to fetch», «Load failed», «NetworkError…» — у кожного браузера свій текст);
 * timeout / aborted; інакше — назва типу помилки.
 */
export function failureParams(err: unknown): { reason: string; fields?: string } {
  if (err instanceof HttpError) {
    return err.fields ? { reason: err.message, fields: err.fields } : { reason: err.message };
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { reason: "offline" };
  if (err instanceof Error) {
    if (err.name === "TimeoutError") return { reason: "timeout" };
    if (err.name === "AbortError") return { reason: "aborted" };
    if (err.name === "TypeError") return { reason: "network" };
    return { reason: err.name.slice(0, 60) || "Error" };
  }
  return { reason: "unknown" };
}
