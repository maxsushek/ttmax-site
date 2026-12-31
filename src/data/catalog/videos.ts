// src/data/catalog/videos.ts
// Відео з нашого YouTube-каналу на картках товарів: slug товару → один ролик саме про цей товар.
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

// Рекламний ролик Viscaria (3D, 30 с); ракетка в кадрі — з накладками Dignics 09C.
const viscariaAd: ProductVideo = {
  youtubeId: "ANlemw092QM",
  vertical: true,
  title: {
    ua: "Butterfly Viscaria: сім шарів основи зблизька",
    ru: "Butterfly Viscaria: семь слоёв основания вблизи",
  },
  description: {
    ua: "Основа Butterfly Viscaria зблизька: 5 шарів деревини і 2 шари Arylate-Carbon під шпоном Koto, товщина 5,8 мм, ручки FL і ST, вага 86–90 г. Ракетка в кадрі — з накладками Dignics 09C.",
    ru: "Основание Butterfly Viscaria вблизи: 5 слоёв дерева и 2 слоя Arylate-Carbon под шпоном Koto, толщина 5,8 мм, ручки FL и ST, вес 86–90 г. Ракетка в кадре — с накладками Dignics 09C.",
  },
  uploadDate: "2026-12-31T02:47:09-08:00",
  duration: "PT30S",
  files: {
    vertical: { src: "/video/viscaria-v1-9x16.mp4", poster: "/video/viscaria-v1-9x16.webp" },
    wide: { src: "/video/viscaria-v1-16x9.mp4", poster: "/video/viscaria-v1-16x9.webp" },
  },
};

// Рекламний ролик Rozena (3D, 30 с); у кадрі — накладка на основі Petr Korbel.
const rozenaAd: ProductVideo = {
  youtubeId: "ToBBhAi4Y5E",
  vertical: true,
  title: {
    ua: "Butterfly Rozena: накладка, яка прощає помилки",
    ru: "Butterfly Rozena: накладка, которая прощает ошибки",
  },
  description: {
    ua: "Накладка Butterfly Rozena зблизька: топшит High Tension, губка Spring Sponge 35°, товщини 1,7, 1,9 і 2,1 мм, червона й чорна. Ракетка в кадрі — на основі Petr Korbel.",
    ru: "Накладка Butterfly Rozena вблизи: топшит High Tension, губка Spring Sponge 35°, толщины 1,7, 1,9 и 2,1 мм, красная и чёрная. Ракетка в кадре — на основании Petr Korbel.",
  },
  uploadDate: "2026-12-28T09:25:05-08:00",
  duration: "PT30S",
  files: {
    vertical: { src: "/video/rozena-v1-9x16.mp4", poster: "/video/rozena-v1-9x16.webp" },
    wide: { src: "/video/rozena-v1-16x9.mp4", poster: "/video/rozena-v1-16x9.webp" },
  },
};

// Рекламний ролик Revoldia CNF (3D, 30 с); у кадрі — основа з накладками Dignics 09C.
const revoldiaCnfAd: ProductVideo = {
  youtubeId: "t_TtnSy8hpo",
  vertical: true,
  title: {
    ua: "Butterfly Revoldia CNF: основа з нановолокном зблизька",
    ru: "Butterfly Revoldia CNF: основание с нановолокном вблизи",
  },
  description: {
    ua: "Основа Butterfly Revoldia CNF зблизька: 5 шарів деревини і 2 шари нановолокна CNF під шпоном, товщина 5,7 мм, вага 88–91 г, ручка FL. Ракетка в кадрі — з накладками Dignics 09C.",
    ru: "Основание Butterfly Revoldia CNF вблизи: 5 слоёв дерева и 2 слоя нановолокна CNF под шпоном, толщина 5,7 мм, вес 88–91 г, ручка FL. Ракетка в кадре — с накладками Dignics 09C.",
  },
  uploadDate: "2026-12-26T02:59:59-08:00",
  duration: "PT30S",
  files: {
    vertical: { src: "/video/revoldia-cnf-v1-9x16.mp4", poster: "/video/revoldia-cnf-v1-9x16.webp" },
    wide: { src: "/video/revoldia-cnf-v1-16x9.mp4", poster: "/video/revoldia-cnf-v1-16x9.webp" },
  },
};

// Рекламний ролик Timo Boll ALC (3D, 30 с); ракетка в кадрі — з Dignics 09C.
const timoBollAlcAd: ProductVideo = {
  youtubeId: "XZ_SeEaxbw4",
  vertical: true,
  title: {
    ua: "Butterfly Timo Boll ALC: сім шарів основи зблизька",
    ru: "Butterfly Timo Boll ALC: семь слоёв основания вблизи",
  },
  description: {
    ua: "Основа Butterfly Timo Boll ALC зблизька: 5 шарів деревини і 2 шари Arylate-Carbon під шпоном, ручки FL, ST і AN, вага 85–90 г. Ракетка в кадрі — з накладками Dignics 09C.",
    ru: "Основание Butterfly Timo Boll ALC вблизи: 5 слоёв дерева и 2 слоя Arylate-Carbon под шпоном, ручки FL, ST и AN, вес 85–90 г. Ракетка в кадре — с накладками Dignics 09C.",
  },
  uploadDate: "2026-12-24T05:26:48-08:00",
  duration: "PT30S",
  files: {
    vertical: { src: "/video/timo-boll-alc-v1-9x16.mp4", poster: "/video/timo-boll-alc-v1-9x16.webp" },
    wide: { src: "/video/timo-boll-alc-v1-16x9.mp4", poster: "/video/timo-boll-alc-v1-16x9-2.webp" },
  },
};

// Рекламний ролик Dignics 09C (3D, 27 с); у кадрі — накладка на основі Viscaria.
const dignics09cAd: ProductVideo = {
  youtubeId: "pCQ0BfnScyk",
  vertical: true,
  title: {
    ua: "Butterfly Dignics 09C: липка поверхня і тверда губка зблизька",
    ru: "Butterfly Dignics 09C: липкая поверхность и твёрдая губка вблизи",
  },
  description: {
    ua: "Накладка Butterfly Dignics 09C зблизька: липкий топшит, тверда губка Spring Sponge X 44°, товщини 1,9 і 2,1 мм, червона й чорна. Ракетка в кадрі — на основі Viscaria.",
    ru: "Накладка Butterfly Dignics 09C вблизи: липкий топшит, твёрдая губка Spring Sponge X 44°, толщины 1,9 и 2,1 мм, красная и чёрная. Ракетка в кадре — на основании Viscaria.",
  },
  uploadDate: "2026-12-23T10:44:25-08:00",
  duration: "PT27S",
  files: {
    vertical: { src: "/video/dignics-09c-v1-9x16.mp4", poster: "/video/dignics-09c-v1-9x16.webp" },
    wide: { src: "/video/dignics-09c-v1-16x9.mp4", poster: "/video/dignics-09c-v1-16x9.webp" },
  },
};

// Рекламний ролик Zyre 03 (3D, 32 с); у кадрі — накладка на основі Viscaria.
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

// Збірка Timo Boll ALC + Dignics 09C (червона) + Dignics 05 (чорна).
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

// Збірка Apolonia ZLC + Zyre 03 (FH) + Tenergy 05 FX (BH).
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

// ⚠️ НАВІЩО: одна картка — один ролик, і кожен ролик — лише на одній картці (рішення власника 29.12.2026:
// з кількома роликами картка перевантажена). Ролик іде на картку товару, про який він знятий, а не на
// картки всього, що є в кадрі. Збірка ракетки — на картку одного товару зі збірки.
export const productVideos: Record<string, ProductVideo> = {
  viscaria: viscariaAd,
  rozena: rozenaAd,
  "revoldia-cnf": revoldiaCnfAd,
  "timo-boll-alc": timoBollAlcAd,
  "dignics-09c": dignics09cAd,
  "zyre-03": zyre03Ad,
  // Дві статті блогу описують саме цю збірку й беруть ролик звідси.
  "dignics-05": timoBollAlcDignics,
  "apolonia-zlc": apoloniaZlcZyreTenergy,
};

export function getProductVideos(slug: string): ProductVideo[] {
  const video = productVideos[slug];
  return video ? [video] : [];
}
