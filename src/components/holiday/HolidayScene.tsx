"use client";

import { useEffect, useState, type CSSProperties } from "react";

/**
 * Рухаються лише transform і opacity окремих елементів — це робить відеокарта, без перемальовки.
 * ⚠️ Іграшки й вогники навмисно НЕ всередині SVG з гілками: анімація всередині SVG
 * перемальовувала б тисячі голок у кожному кадрі.
 */
const CSS = `
@keyframes hd-fall{from{transform:translate3d(0,-8vh,0)}to{transform:translate3d(0,108vh,0)}}
@keyframes hd-sway{from{transform:translate3d(-22px,0,0) rotate(-40deg)}to{transform:translate3d(22px,0,0) rotate(50deg)}}
@keyframes hd-swing{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@keyframes hd-glow{from{opacity:.25}to{opacity:1}}
.hd-snow{position:fixed;inset:0;z-index:30;overflow:hidden;pointer-events:none}
.hd-flake{position:absolute;top:0;animation:hd-fall linear infinite;will-change:transform}
.hd-flake>*{display:block;animation:hd-sway ease-in-out infinite alternate}
.hd-dot{border-radius:50%;background:radial-gradient(circle,#fff 0,rgba(255,255,255,.75) 40%,transparent 72%)}
.hd-corner{position:absolute;top:64px;z-index:20;pointer-events:none;aspect-ratio:4/3;width:clamp(150px,30vw,400px)}
.hd-corner.hd-small{width:clamp(96px,15vw,210px)}
.hd-corner>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.hd-toy{position:absolute;transform-origin:50% 0;animation:hd-swing ease-in-out infinite alternate}
.hd-toy>svg{display:block;width:100%;height:auto;overflow:visible}
.hd-lamp{position:absolute;width:5px;height:5px;margin:-2.5px;border-radius:50%;animation:hd-glow ease-in-out infinite alternate}
@media (max-width:767px){.hd-flake:nth-child(n+19){display:none}}
`;

/* ───────────── Сніг ───────────── */

type Flake = { left: number; size: number; fall: number; delay: number; sway: number; opacity: number; star: boolean };

function makeFlakes(count: number): Flake[] {
  return Array.from({ length: count }, (_, i) => {
    const star = i % 3 === 0;
    const depth = Math.random();
    const fall = 38 - depth * 16; // 22–38 с на екран: сніг має бути повільним
    return {
      left: ((i * 61.8) % 100) + Math.random() * 3,
      size: star ? 11 + depth * 9 : 3 + depth * 5,
      fall,
      delay: -Math.random() * fall,
      sway: 5 + Math.random() * 5,
      opacity: 0.25 + depth * 0.4,
      star,
    };
  });
}

function Star({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round">
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <path key={a} transform={`rotate(${a})`} d="M0 0V-11M0 -7L-3 -10M0 -7L3 -10M0 -4L-2 -6M0 -4L2 -6" />
      ))}
    </svg>
  );
}

function Snow() {
  const [flakes] = useState(() => makeFlakes(34));
  return (
    <div className="hd-snow">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="hd-flake"
          style={{ left: `${f.left}%`, opacity: f.opacity, animationDuration: `${f.fall}s`, animationDelay: `${f.delay}s` }}
        >
          <span
            className={f.star ? undefined : "hd-dot"}
            style={{ width: f.size, height: f.size, animationDuration: `${f.sway}s` }}
          >
            {f.star && <Star size={f.size} />}
          </span>
        </span>
      ))}
    </div>
  );
}

/* ───────────── Ялинові гілки ───────────── */

/** Гілка від (x0,y0) до (x1,y1) із прогином; голки з обох боків, до кінчика коротші. */
function twig(x0: number, y0: number, x1: number, y1: number, sag: number, len: number) {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2 - sag;
  const steps = Math.round(Math.hypot(x1 - x0, y1 - y0) / 2.6);
  const n = (v: number) => v.toFixed(1);
  let needles = "";
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1;
    const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    const dir = Math.atan2(
      2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy),
      2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx),
    );
    for (const side of [-1, 1]) {
      // Псевдовипадковість від номера голки: гілка однакова при кожному рендері.
      const r = Math.abs(Math.sin(i * 12.9 + side * 4.1 + x1) * 43.7) % 1;
      const a = dir + side * (0.95 - t * 0.45 + r * 0.3);
      const l = len * (1 - t * 0.5) * (0.75 + r * 0.4);
      needles += `M${n(x)} ${n(y)}L${n(x + Math.cos(a) * l)} ${n(y + Math.sin(a) * l)}`;
    }
  }
  return { spine: `M${x0} ${y0}Q${n(cx)} ${n(cy)} ${x1} ${y1}`, needles };
}

const LAYERS = [
  {
    color: "#0C3A28",
    width: 2.2,
    twigs: [twig(-10, -6, 372, 44, 10, 34), twig(-10, 0, 40, 236, -6, 32), twig(0, 0, 250, 128, 14, 34)],
  },
  {
    color: "#17603F",
    width: 1.8,
    twigs: [twig(-10, -10, 312, 78, 18, 30), twig(-8, 0, 118, 200, 0, 30), twig(120, 4, 262, 34, 6, 24)],
  },
  {
    color: "#2E8B5B",
    width: 1.4,
    twigs: [twig(-10, -4, 190, 132, 16, 27), twig(-10, 10, 72, 158, 4, 24), twig(60, 10, 250, 62, 12, 22)],
  },
];

function Branches({ mirrored }: { mirrored: boolean }) {
  return (
    <svg viewBox="0 0 400 300" fill="none" strokeLinecap="round" style={mirrored ? { transform: "scaleX(-1)" } : undefined}>
      {LAYERS.map((layer) => (
        <g key={layer.color}>
          {layer.twigs.map((t) => (
            <g key={t.spine}>
              <path d={t.spine} stroke="#4A3423" strokeWidth={3} />
              <path d={t.needles} stroke={layer.color} strokeWidth={layer.width} />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

/* ───────────── Іграшки ───────────── */

type ToyKind = "red" | "gold" | "lime" | "ball" | "racket";
type Toy = { kind: ToyKind; x: number; y: number; w: number; cord: number; dur: number };

const BALLS: Record<Exclude<ToyKind, "racket">, [string, string, string]> = {
  red: ["#FF8A7A", "#D4202E", "#5E0711"],
  gold: ["#FFF0B8", "#E0A526", "#6B4308"],
  lime: ["#FBFFD2", "#CFE62F", "#5C6A08"],
  ball: ["#FFFFFF", "#F1EFE8", "#A9A59A"], // тенісний мʼячик
};

function ToySvg({ kind, cord, id }: { kind: ToyKind; cord: number; id: string }) {
  const h = cord + (kind === "racket" ? 66 : 48);
  return (
    <svg viewBox={`0 0 40 ${h}`}>
      <path d={`M20 0V${cord + 4}`} stroke="#D9C27A" strokeWidth="1" />
      {kind === "racket" ? (
        <g transform={`translate(0 ${cord})`}>
          <rect x="16.5" y="2" width="7" height="24" rx="2.5" fill="#C98F54" />
          <path d="M16.5 25L11 32H29L23.5 25Z" fill="#E0B07A" />
          <circle cx="20" cy="45" r="18" fill="#E0B07A" />
          <path d="M5.2 37A17 17 0 1 0 34.8 37Z" fill="#D4202E" />
          <path d="M8 47A13 13 0 0 0 15 57" stroke="#FF9A8E" strokeWidth="2" strokeLinecap="round" fill="none" />
        </g>
      ) : (
        <g transform={`translate(0 ${cord})`}>
          <defs>
            <radialGradient id={id} cx=".35" cy=".3" r=".75">
              <stop offset="0" stopColor={BALLS[kind][0]} />
              <stop offset=".45" stopColor={BALLS[kind][1]} />
              <stop offset="1" stopColor={BALLS[kind][2]} />
            </radialGradient>
          </defs>
          <rect x="15.5" y="3" width="9" height="7" rx="1.5" fill="#D9B44A" />
          <circle cx="20" cy="27" r="18.5" fill={`url(#${id})`} />
          {kind === "ball" ? (
            <path d="M6 15Q20 27 34 39" stroke="#C9C5B9" strokeWidth=".8" fill="none" />
          ) : (
            <path d="M2.6 24Q20 33 37.4 24M2.6 30Q20 39 37.4 30" stroke="#fff" strokeOpacity=".45" strokeWidth="1.3" fill="none" />
          )}
          <ellipse cx="13.5" cy="19" rx="4" ry="2.6" fill="#fff" opacity=".75" transform="rotate(-38 13.5 19)" />
        </g>
      )}
    </svg>
  );
}

// x, y, w — у відсотках від кута; x рахується від зовнішнього краю екрана.
const LEFT: Toy[] = [
  { kind: "gold", x: 8, y: 50, w: 12, cord: 22, dur: 4.6 },
  { kind: "red", x: 27, y: 40, w: 14, cord: 18, dur: 5.4 },
  { kind: "ball", x: 48, y: 28, w: 10, cord: 26, dur: 4.2 },
  { kind: "lime", x: 70, y: 18, w: 9, cord: 16, dur: 5 },
];
const RIGHT: Toy[] = [
  { kind: "red", x: 7, y: 52, w: 12, cord: 16, dur: 5.2 },
  { kind: "racket", x: 25, y: 38, w: 14, cord: 20, dur: 5.8 },
  { kind: "gold", x: 47, y: 28, w: 12, cord: 14, dur: 4.4 },
  { kind: "red", x: 70, y: 18, w: 8, cord: 24, dur: 4.9 },
];

const LAMPS: [number, number][] = [[6, 24], [17, 12], [20, 44], [33, 28], [42, 10], [52, 24], [61, 9], [74, 16], [86, 13], [9, 66]];
const LAMP_COLORS = ["#FFD67A", "#FF7A6B", "#E8FF47"];

function Corner({ side, home }: { side: "left" | "right"; home: boolean }) {
  const at = (x: number): CSSProperties => ({ [side]: `${x}%` });
  return (
    <div className={home ? "hd-corner" : "hd-corner hd-small"} style={{ [side]: 0 }}>
      <Branches mirrored={side === "right"} />
      {LAMPS.map(([x, y], i) => {
        const color = LAMP_COLORS[i % 3];
        return (
          <span
            key={i}
            className="hd-lamp"
            style={{
              ...at(x),
              top: `${y}%`,
              background: color,
              boxShadow: `0 0 8px 2px ${color}88`,
              animationDuration: `${1.8 + (i % 4) * 0.5}s`,
              animationDelay: `${-i * 0.7}s`,
            }}
          />
        );
      })}
      {(side === "left" ? LEFT : RIGHT).map((toy, i) => (
        <span
          key={i}
          className="hd-toy"
          style={{ ...at(toy.x), top: `${toy.y}%`, width: `${toy.w}%`, animationDuration: `${toy.dur}s`, animationDelay: `${-i * 1.3}s` }}
        >
          <ToySvg kind={toy.kind} cord={toy.cord} id={`hd-${side}-${i}`} />
        </span>
      ))}
    </div>
  );
}

/** Головна — пишні гілки в обох кутах; решта сторінок — невелика гілка праворуч, щоб не закривати хлібні крихти. */
export function HolidayScene({ home }: { home: boolean }) {
  const [still, setStill] = useState(true);
  useEffect(() => {
    // Хто просив менше руху — бачить нерухомі гілки без снігу.
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return (
    <div aria-hidden>
      <style>{CSS}</style>
      {!still && <Snow />}
      {home && <Corner side="left" home />}
      <Corner side="right" home={home} />
    </div>
  );
}
