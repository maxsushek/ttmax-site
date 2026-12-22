// src/data/catalog/videos.ts
// Відео з нашого YouTube-каналу на картках товарів: slug товару → список роликів (нові — першими).
// uploadDate — справжня дата публікації з YouTube (потрібна для VideoObject у JSON-LD), не вигадувати.
import type { Locale } from "@/i18n/config";

/** Дві версії одного ролика з public/video: телефон отримує vertical, ширший екран — wide. */
export interface VideoFiles {
  vertical: { src: string; poster: string };
  wide: { src: string; poster: string };
}

export interface ProductVideo {
  /** ID ролика YouTube (з посилання /shorts/<id> або ?v=<id>). */
  youtubeId: string;
  /** Shorts — вертикальний кадр 9:16; звичайне відео — 16:9. */
  vertical: boolean;
  /** Підпис над плеєром і назва в JSON-LD. */
  title: Record<Locale, string>;
  /** Короткий опис для JSON-LD (VideoObject.description). */
  description: Record<Locale, string>;
  /** ISO-дата публікації на YouTube. */
  uploadDate: string;
  /** Тривалість у форматі ISO 8601 (PT32S) — для JSON-LD. */
  duration?: string;
  /**
   * Власні файли замість плеєра YouTube — коли ролик є і вертикальним, і горизонтальним: Shorts на
   * компʼютері лишає порожні боки. Нова версія ролика — нове імʼя файлу, бо старий може бути в кеші.
   */
  files?: VideoFiles;
}

// Рекламний ролик Zyre 03 (3D, 32 с); у кадрі — накладка на основі Viscaria, тож він і на її картці.
const zyre03Ad: ProductVideo = {
  youtubeId: "fUA2ohu9e9I",
  vertical: true,
  title: {
    ua: "Butterfly Zyre 03: з чого зроблена і що дає у грі",
    ru: "Butterfly Zyre 03: из чего сделана и что даёт в игре",
  },
  description: {
    ua: "Накладка Butterfly Zyre 03 зблизька: топшит Ricosheet із низькими щільними шипами, тверда губка Spring Sponge X 44°, товщини 2,5 і 2,7 мм. Ракетка в кадрі — на основі Viscaria.",
    ru: "Накладка Butterfly Zyre 03 вблизи: топшит Ricosheet с низкими плотными шипами, твёрдая губка Spring Sponge X 44°, толщины 2,5 и 2,7 мм. Ракетка в кадре — на основании Viscaria.",
  },
  uploadDate: "2026-12-22T01:41:12-08:00",
  duration: "PT32S",
  files: {
    vertical: { src: "/video/zyre-03-v5-9x16.mp4", poster: "/video/zyre-03-v5-9x16.webp" },
    wide: { src: "/video/zyre-03-v5-16x9.mp4", poster: "/video/zyre-03-v5-16x9.webp" },
  },
};

// Збірка Timo Boll ALC + Dignics 09C (червона) + Dignics 05 (чорна) — на картках усіх трьох товарів.
const timoBollAlcDignics: ProductVideo = {
  youtubeId: "tRoiMzjrNFM",
  vertical: true,
  title: {
    ua: "Відеоогляд Timo Boll ALC + Dignics 09C + Dignics 05",
    ru: "Видеообзор Timo Boll ALC + Dignics 09C + Dignics 05",
  },
  description: {
    ua: "Збираємо ракетку Butterfly: основа Timo Boll ALC, липка Dignics 09C і нелипка Dignics 05.",
    ru: "Собираем ракетку Butterfly: основание Timo Boll ALC, липкая Dignics 09C и нелипкая Dignics 05.",
  },
  uploadDate: "2026-12-09T05:53:22-08:00",
};

// Збірка Apolonia ZLC + Zyre 03 (FH) + Tenergy 05 FX (BH) — на картках усіх трьох товарів.
const apoloniaZlcZyreTenergy: ProductVideo = {
  youtubeId: "zYD7Nh3wHOQ",
  vertical: true,
  title: {
    ua: "Відеоогляд Apolonia ZLC + Zyre 03 + Tenergy 05 FX",
    ru: "Видеообзор Apolonia ZLC + Zyre 03 + Tenergy 05 FX",
  },
  description: {
    ua: "Збираємо ракетку Butterfly: основа Apolonia ZLC, Zyre 03 на форхенд і Tenergy 05 FX на бекхенд.",
    ru: "Собираем ракетку Butterfly: основание Apolonia ZLC, Zyre 03 на форхенд и Tenergy 05 FX на бэкхенд.",
  },
  uploadDate: "2026-10-30T13:13:31-07:00",
};

export const productVideos: Record<string, ProductVideo[]> = {
  "timo-boll-alc": [timoBollAlcDignics],
  "dignics-09c": [timoBollAlcDignics],
  "dignics-05": [timoBollAlcDignics],
  viscaria: [zyre03Ad],
  "apolonia-zlc": [apoloniaZlcZyreTenergy],
  "zyre-03": [zyre03Ad, apoloniaZlcZyreTenergy],
  "tenergy-05-fx": [apoloniaZlcZyreTenergy],
};

export function getProductVideos(slug: string): ProductVideo[] {
  return productVideos[slug] ?? [];
}
