// src/data/catalog/videos.ts
// Відео з нашого YouTube-каналу на картках товарів: slug товару → список роликів.
// uploadDate — справжня дата публікації з YouTube (потрібна для VideoObject у JSON-LD), не вигадувати.
import type { Locale } from "@/i18n/config";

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
}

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
  "apolonia-zlc": [apoloniaZlcZyreTenergy],
  "zyre-03": [apoloniaZlcZyreTenergy],
  "tenergy-05-fx": [apoloniaZlcZyreTenergy],
};

export function getProductVideos(slug: string): ProductVideo[] {
  return productVideos[slug] ?? [];
}
