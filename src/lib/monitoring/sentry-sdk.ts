// Частина SDK Sentry, яку довантажує lib/monitoring/sentry-browser.ts.
//
// ⚠️ Саме окремий модуль зі статичним імпортом двох функцій, а не import("@sentry/nextjs"):
// динамічний імпорт усього пакета webpack не обрізає, і в чанк ішло все — запис сеансів, віджет
// відгуків тощо: 124 КБ gzip замість кількох десятків.
export { captureException, init } from "@sentry/nextjs";
