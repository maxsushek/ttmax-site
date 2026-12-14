"use client";
// src/components/tg-app/ui.tsx — дрібні спільні елементи мини-застосунку CRM.
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import type { StatusMeta } from "./format";

/* ---------------- Тост ---------------- */

type Toast = { id: number; kind: "ok" | "error"; text: string };
const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), kind, text });
    timer.current = setTimeout(() => setToast(null), 2600);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
        style={{ bottom: "calc(16px + var(--tg-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))" }}
      >
        {toast && (
          <div
            key={toast.id}
            className={`tg-pop max-w-[420px] rounded-2xl px-4 py-3 text-[14px] font-semibold shadow-2xl ${
              toast.kind === "ok" ? "bg-accent text-[#0A0C10]" : "bg-danger text-white"
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/* ---------------- Статус ---------------- */

export function StatusPill({ meta, size = "sm" }: { meta: StatusMeta; size?: "sm" | "md" }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ${
        size === "md" ? "px-3 py-1.5 text-[13px]" : "px-2 py-0.5 text-[11.5px]"
      }`}
      style={{ color: meta.color, background: `${meta.color}1F`, boxShadow: `inset 0 0 0 1px ${meta.color}33` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
      {meta.label}
    </span>
  );
}

/* ---------------- Секція картки ---------------- */

export function Section({
  title,
  aside,
  children,
  accent,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  accent?: string;
}) {
  return (
    <section className="rounded-[20px] border border-border-subtle bg-bg-raised p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2
          className="font-display text-[12px] font-bold uppercase tracking-[0.12em]"
          style={{ color: accent ?? "#8A8F98" }}
        >
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/* ---------------- Заглушки завантаження ---------------- */

export function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-[20px] border border-border-subtle bg-bg-raised p-4">
      <div className="mb-3 h-3 w-32 rounded bg-white/[0.06]" />
      <div className="mb-2 h-5 w-48 rounded bg-white/[0.08]" />
      <div className="h-3 w-40 rounded bg-white/[0.05]" />
    </div>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
      aria-hidden
    />
  );
}

/* ---------------- Повноекранне повідомлення ---------------- */

export function Notice({
  icon,
  title,
  text,
  action,
}: {
  icon: string;
  title: string;
  text: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-8 text-center">
      <div className="mb-4 text-5xl">{icon}</div>
      <h1 className="mb-2 font-display text-xl font-bold uppercase tracking-tight">{title}</h1>
      <div className="max-w-[320px] text-[15px] leading-relaxed text-ink-muted">{text}</div>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <span className="font-display text-[19px] font-bold tracking-tight">
        TT<span className="text-accent">MAX</span>
      </span>
      <span className="rounded-md bg-accent/15 px-1.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
        CRM
      </span>
    </div>
  );
}
