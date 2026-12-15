// Next виконує цей файл до гідратації на кожній сторінці (сайт, /admin, /tg).
//
// Sentry тут лише ставить перехоплювачі помилок, а сам SDK довантажує після завантаження
// сторінки — чому так, див. lib/monitoring/sentry-browser.ts. Лише помилки JS: без трасування
// (вирізане з бандла, next.config.ts), запису сеансів (вони є в PostHog) і віджета відгуків.
import { startSentry } from "@/lib/monitoring/sentry-browser";

startSentry();
