// src/components/catalog/ProductVideos.tsx
// Блок «Відео» на картці товару + VideoObject у JSON-LD (дані — src/data/catalog/videos.ts).
import type { Locale } from "@/i18n/config";
import type { ProductVideo } from "@/data/catalog/videos";
import { videoJsonLd } from "@/lib/seo/video-ld";
import { VideoFigure } from "./VideoFigure";

const HEADING: Record<Locale, string> = { ua: "Відео", ru: "Видео" };

export function ProductVideos({ videos, locale }: { videos: ProductVideo[]; locale: Locale }) {
  if (videos.length === 0) return null;

  const ld = videos.map((v) => videoJsonLd(v, locale));

  return (
    <section>
      <h2 className="mb-5 mt-2 font-display text-lg font-bold uppercase tracking-[0.04em]">
        {HEADING[locale]}
      </h2>
      <div className="flex flex-wrap gap-6">
        {videos.map((v) => (
          <VideoFigure key={v.youtubeId} video={v} locale={locale} />
        ))}
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </section>
  );
}
