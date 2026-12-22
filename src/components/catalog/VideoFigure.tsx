// src/components/catalog/VideoFigure.tsx
// Ролик із підписом і посиланням на YouTube — для картки товару й розділу статті.
import type { Locale } from "@/i18n/config";
import type { ProductVideo } from "@/data/catalog/videos";
import { videoWatchUrl } from "@/lib/seo/video-ld";
import { AdaptiveVideo } from "./AdaptiveVideo";
import { YouTubeFacade } from "./YouTubeFacade";

const PLAY: Record<Locale, string> = { ua: "Відтворити відео", ru: "Воспроизвести видео" };
const WATCH: Record<Locale, string> = { ua: "Дивитися на YouTube", ru: "Смотреть на YouTube" };

function widthClass(v: ProductVideo): string {
  if (v.files) return "max-w-[300px] md:max-w-[720px]";
  return v.vertical ? "max-w-[300px]" : "max-w-[720px]";
}

export function VideoFigure({
  video: v,
  locale,
  className = "",
}: {
  video: ProductVideo;
  locale: Locale;
  className?: string;
}) {
  return (
    <figure className={`w-full ${widthClass(v)} ${className}`}>
      {v.files ? (
        <AdaptiveVideo files={v.files} title={v.title[locale]} playLabel={PLAY[locale]} />
      ) : (
        <YouTubeFacade
          youtubeId={v.youtubeId}
          title={v.title[locale]}
          vertical={v.vertical}
          playLabel={PLAY[locale]}
        />
      )}
      <figcaption className="mt-3 font-body text-sm font-semibold text-ink">{v.title[locale]}</figcaption>
      <a
        href={videoWatchUrl(v)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 inline-block font-body text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline"
      >
        {WATCH[locale]} ↗
      </a>
    </figure>
  );
}
