"use client";
// src/components/tg-app/ui.tsx — спільні елементи мини-застосунку CRM у стилі візитки TT-MAX.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { PINK, initials, type StatusMeta } from "./format";
import { IconCheck } from "./icons";

/* ---------------- Знак і логотип (як на візитці) ---------------- */

/** Два рожеві крила. animate — розкриваються пружиною при першій появі. */
export function Mark({ size = 24, animate = false }: { size?: number; animate?: boolean }) {
  return (
    // ⚠️ Анимація — на <g>, а не на самих еліпсах: CSS transform замінив би їхній rotate().
    <svg viewBox="0 0 100 74" width={(size * 100) / 74} height={size} aria-hidden>
      <g className={animate ? "tg-wing tg-wing-l" : undefined}>
        <ellipse cx="35" cy="46" rx="28" ry="17.5" transform="rotate(24 35 46)" fill={PINK} />
      </g>
      <g className={animate ? "tg-wing tg-wing-r" : undefined}>
        <ellipse cx="71" cy="31" rx="16" ry="28" transform="rotate(26 71 31)" fill={PINK} />
      </g>
    </svg>
  );
}

export function Logo({ animate = false }: { animate?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Mark size={22} animate={animate} />
      <span className="text-[15px] font-semibold tracking-[0.16em] text-white">TT-MAX</span>
      <span className="rounded-full border border-white/10 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-[#8E8E93]">
        CRM
      </span>
    </div>
  );
}

/* ---------------- Тост ---------------- */

/** Кнопка в тості — напр. «Скасувати» після зміни етапу. */
export type ToastAction = { label: string; run: () => void };
type Toast = { id: number; kind: "ok" | "error"; text: string; action?: ToastAction };
type PushToast = (kind: Toast["kind"], text: string, action?: ToastAction) => void;
const ToastCtx = createContext<PushToast>(() => undefined);

/** Тост із кнопкою висить довше: треба встигнути прочитати й дотягнутися. */
const TOAST_MS = 2400;
const TOAST_ACTION_MS = 5000;

/** Шар для шторок у ToastProvider (див. Sheet). */
const SHEET_LAYER_ID = "tg-sheet-layer";

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const push = useCallback<PushToast>((kind, text, action) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), kind, text, action });
    timer.current = setTimeout(() => setToast(null), action ? TOAST_ACTION_MS : TOAST_MS);
  }, []);
  const act = (a: ToastAction) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
    a.run();
  };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      {/* Шар для шторок (Sheet) — поза анімованими обгортками екранів і під тостом. */}
      <div id={SHEET_LAYER_ID} />
      {/* Над плаваючою кнопкою «Подзвонити» (52 px + 20 px відступ), щоб її не перекривати. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
        style={{
          bottom: "calc(84px + var(--tg-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))",
        }}
      >
        {toast && (
          <div
            key={toast.id}
            className={`tg-pop flex max-w-full items-center gap-2.5 rounded-full border border-white/10 bg-[#161618]/90 py-2.5 pl-2.5 text-[14px] font-medium text-white shadow-[0_20px_50px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl ${
              toast.action ? "pointer-events-auto pr-1.5" : "pr-4"
            }`}
          >
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full text-white"
              style={{ background: toast.kind === "ok" ? PINK : "#FF6B6B" }}
            >
              {toast.kind === "ok" ? (
                <IconCheck size={14} strokeWidth={2.5} />
              ) : (
                <span className="text-[13px] font-bold">!</span>
              )}
            </span>
            <span className="min-w-0 truncate">{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => toast.action && act(toast.action)}
                className="tg-press -my-1 ml-1 h-9 shrink-0 rounded-full bg-white px-4 text-[13.5px] font-semibold text-[#09090B]"
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/* ---------------- Статус ---------------- */

export function StatusTag({ meta, size = "sm" }: { meta: StatusMeta; size?: "sm" | "md" }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-medium ${
        size === "md" ? "text-[13px]" : "text-[12px]"
      }`}
      style={{ color: meta.color }}
    >
      <span
        className="h-[7px] w-[7px] rounded-full"
        style={{ background: meta.color, boxShadow: `0 0 10px ${meta.color}` }}
      />
      {meta.label}
    </span>
  );
}

/* ---------------- Аватар з ініціалами ---------------- */

export function Avatar({
  name,
  color,
  size = 44,
  glow = false,
}: {
  name: string;
  color: string;
  size?: number;
  glow?: boolean;
}) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold tracking-wide text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        background: `radial-gradient(circle at 30% 25%, ${color}55, ${color}14 70%)`,
        boxShadow: `inset 0 0 0 1px ${color}55${glow ? `, 0 0 24px -6px ${color}` : ""}`,
      }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

/* ---------------- Секція ---------------- */

export function Section({
  title,
  aside,
  children,
  i = 0,
  className = "",
}: {
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
  i?: number;
  className?: string;
}) {
  return (
    <section className={`tg-surface tg-rise p-5 ${className}`} style={{ ["--i" as string]: i }}>
      {(title || aside) && (
        <div className="mb-4 flex min-h-[20px] items-center justify-between gap-3">
          {title && <h2 className="tg-label">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/* ---------------- Завантаження ---------------- */

export function SkeletonCard() {
  return (
    <div className="tg-surface flex items-center gap-4 p-4">
      <div className="tg-shimmer h-11 w-11 shrink-0 !rounded-full" />
      <div className="flex-1 space-y-2.5">
        <div className="tg-shimmer h-3 w-24" />
        <div className="tg-shimmer h-4 w-40" />
        <div className="tg-shimmer h-3 w-32" />
      </div>
    </div>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-4 w-4 animate-spin rounded-full border-[1.75px] border-current border-r-transparent ${className}`}
      aria-hidden
    />
  );
}

/* ---------------- Повноекранне повідомлення ---------------- */

export function Notice({
  title,
  text,
  action,
}: {
  title: string;
  text: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="tg-fade flex min-h-[80vh] flex-col items-center justify-center px-8 text-center">
      <div className="mb-8">
        <Mark size={54} animate />
      </div>
      <h1 className="mb-3 text-[22px] font-semibold tracking-tight">{title}</h1>
      <div className="max-w-[320px] text-[15px] leading-relaxed text-[#8E8E93]">{text}</div>
      {action && <div className="mt-8">{action}</div>}
    </div>
  );
}

export function PinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tg-press rounded-full px-6 py-3 text-[15px] font-semibold text-white shadow-[0_12px_30px_-10px_rgba(242,39,126,0.8)]"
      style={{ background: PINK }}
    >
      {children}
    </button>
  );
}

/* ---------------- Число, що «набігає» ---------------- */

export function useCountUp(value: number, ms = 800): number {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(a + (value - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, ms]);
  return shown;
}

/* ---------------- Шторка й поле вводу ---------------- */

export const inputCls =
  "w-full rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 text-[16px] text-white placeholder:text-[#5A5A60] transition-colors focus:border-[#F2277E]/50 focus:bg-white/[0.05] focus:outline-none";

/**
 * Нижня шторка: затемнення, поява знизу, закриття тапом поза нею.
 * ⚠️ НАВІЩО портал: картка клієнта, відкрита кнопкою з групи (без View Transitions), сидить в
 * обгортці з анімацією transform, і position:fixed рахувався від неї, а не від екрана. Затемнення
 * розтягувалось на всю довжину картки, а сама шторка опинялась нижче екрана (16.12: на iPhone
 * було видно лише розмиття). Тож шторка рендериться в окремий шар ToastProvider.
 */
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  // Шторки відкриваються лише після дії користувача, тож document уже є; без шару — як раніше.
  const layer = typeof document === "undefined" ? null : document.getElementById(SHEET_LAYER_ID);
  const sheet = (
    <div
      className="tg-fade fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="tg-rise mx-auto w-full max-w-[560px] rounded-t-[28px] border-t border-white/[0.08] bg-[#111113] px-5 pb-[calc(24px+env(safe-area-inset-bottom,0px))] pt-3"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={title}
      >
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-white/15" />
        <div className="text-[20px] font-semibold tracking-[-0.02em] text-white">{title}</div>
        {subtitle && <p className="mt-1 text-[13.5px] text-[#8E8E93]">{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
  return layer ? createPortal(sheet, layer) : sheet;
}
