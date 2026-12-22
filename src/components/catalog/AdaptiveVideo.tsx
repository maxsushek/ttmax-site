"use client";
// src/components/catalog/AdaptiveVideo.tsx
// Ролик із двома версіями: на телефоні — вертикальна 9:16, від 768px — горизонтальна 16:9.
// До кліку вантажиться лише обкладинка потрібної версії; відео (~6 МБ) — тільки після кліку.
import { useState } from "react";
import type { VideoFiles } from "@/data/catalog/videos";

/** Та сама межа, що й `md:` у класах нижче, — змінювати разом. */
const WIDE = "(min-width: 768px)";

// Safari на iPhone не запускає відео зі звуком через атрибут autoplay — лише викликом play() у
// момент дотику. Якщо браузер усе ж відмовить, на плеєрі лишаються кнопки керування.
function play(el: HTMLVideoElement | null) {
  el?.play().catch(() => {});
}

export function AdaptiveVideo({
  files,
  title,
  playLabel,
}: {
  files: VideoFiles;
  title: string;
  playLabel: string;
}) {
  const [active, setActive] = useState<VideoFiles[keyof VideoFiles] | null>(null);

  return (
    <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[20px] border border-border-strong bg-black md:aspect-video">
      {active ? (
        <video
          ref={play}
          className="absolute inset-0 h-full w-full object-contain"
          src={active.src}
          poster={active.poster}
          title={title}
          controls
          playsInline
        />
      ) : (
        <button
          type="button"
          onClick={() => setActive(window.matchMedia(WIDE).matches ? files.wide : files.vertical)}
          aria-label={`${playLabel}: ${title}`}
          className="group absolute inset-0 h-full w-full"
        >
          <picture>
            <source media={WIDE} srcSet={files.wide.poster} />
            {/* eslint-disable-next-line @next/next/no-img-element -- вибір обкладинки за шириною екрана, оптимізатор вимкнено */}
            <img
              src={files.vertical.poster}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
            />
          </picture>
          <PlayBadge />
        </button>
      )}
    </div>
  );
}

/** Лаймова кнопка «Відтворити» — спільна з YouTubeFacade. */
export function PlayBadge() {
  return (
    <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#E8FF47] text-black shadow-lg transition-transform group-hover:scale-105">
      <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7" fill="currentColor" aria-hidden="true">
        <path d="M8 5v14l11-7z" />
      </svg>
    </span>
  );
}
