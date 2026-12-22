// src/lib/seo/video-ld.ts
// Посилання на YouTube і VideoObject для наших роликів — спільні для картки товару й статті.
import { siteConfig } from "@/config/site";
import type { ProductVideo } from "@/data/catalog/videos";
import { localeToLang, type Locale } from "@/i18n/config";

export function videoWatchUrl(v: ProductVideo): string {
  return v.vertical
    ? `https://www.youtube.com/shorts/${v.youtubeId}`
    : `https://www.youtube.com/watch?v=${v.youtubeId}`;
}

/** VideoObject. Ролик із власними файлами віддає в contentUrl сам файл, інакше — сторінку YouTube. */
export function videoJsonLd(v: ProductVideo, locale: Locale) {
  const abs = (path: string) => `${siteConfig.url}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: v.title[locale],
    description: v.description[locale],
    thumbnailUrl: v.files
      ? [abs(v.files.wide.poster), abs(v.files.vertical.poster)]
      : `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`,
    uploadDate: v.uploadDate,
    ...(v.duration ? { duration: v.duration } : {}),
    embedUrl: `https://www.youtube.com/embed/${v.youtubeId}`,
    contentUrl: v.files ? abs(v.files.wide.src) : videoWatchUrl(v),
    inLanguage: localeToLang[locale],
  };
}
