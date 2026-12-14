"use client";
// src/components/tg-app/MiniApp.tsx — мини-застосунок CRM у Telegram (/tg).
//
// Звідки відкривають:
//  • кнопка «📱 Картка клієнта» під заявкою в чаті → /tg?lead=<id> — одразу картка;
//  • кнопка меню «CRM» у чаті з ботом (ставить команда /crm) → список.
// Дані — ті самі таблиці, що в CRM: зміни звідти видно тут за 15–30 с (опитування, поки
// екран відкритий), а зміни звідси — одразу в CRM і в картці в чаті.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TgLeadDetail, TgLeadItem } from "@/lib/tg-app/types";
import { ApiError, fetchLeads } from "./api";
import { TAB_OF, type Tab } from "./format";
import { LeadDetail } from "./LeadDetail";
import { LeadList } from "./LeadList";
import { bindBackButton, copyText, haptic, setupWebApp, webApp, type WebApp } from "./telegram";
import { Notice, ToastProvider, useToast } from "./ui";

const LIST_POLL_MS = 30_000;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

type Boot = { wa: WebApp; initData: string; startLead: string | null } | "waiting" | "no-telegram";

/** Заявка, з якою відкрили: ?lead=<uuid> (кнопка під карткою) або startapp=lead_<uuid> (посилання t.me). */
function startLeadId(wa: WebApp): string | null {
  const q = new URLSearchParams(window.location.search).get("lead");
  const fromQuery = q && UUID_RE.test(q) ? UUID_RE.exec(q)?.[0] : null;
  const sp = wa.initDataUnsafe?.start_param ?? "";
  const fromStart = UUID_RE.exec(sp)?.[0] ?? null;
  return (fromQuery ?? fromStart ?? null)?.toLowerCase() ?? null;
}

export function MiniApp() {
  return (
    <ToastProvider>
      <App />
    </ToastProvider>
  );
}

function App() {
  const [boot, setBoot] = useState<Boot>("waiting");

  // Скрипт Telegram підключено як beforeInteractive, але на повільному WebView даємо йому 2 с.
  useEffect(() => {
    let tries = 0;
    const t = setInterval(() => {
      const wa = webApp();
      tries += 1;
      if (wa || tries > 20) {
        clearInterval(t);
        if (!wa || !wa.initData) return setBoot("no-telegram");
        setupWebApp(wa);
        setBoot({ wa, initData: wa.initData, startLead: startLeadId(wa) });
      }
    }, 100);
    return () => clearInterval(t);
  }, []);

  if (boot === "waiting") return null;
  if (boot === "no-telegram") {
    return (
      <Notice
        icon="🏓"
        title="Відкрийте з Telegram"
        text={
          <>
            Це CRM для менеджерів TT MAX. Відкрийте її кнопкою <b className="text-ink">CRM</b> у чаті з ботом або
            кнопкою <b className="text-ink">📱 Картка клієнта</b> під заявкою.
          </>
        }
      />
    );
  }
  return <Workspace wa={boot.wa} initData={boot.initData} startLead={boot.startLead} />;
}

function Workspace({ wa, initData, startLead }: { wa: WebApp; initData: string; startLead: string | null }) {
  const toast = useToast();
  const [items, setItems] = useState<TgLeadItem[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(startLead);
  const [tab, setTab] = useState<Tab>("new");
  const tabTouched = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [authError, setAuthError] = useState<ApiError | null>(null);
  const [listError, setListError] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const listScroll = useRef(0);

  const onAuthError = useCallback((e: ApiError) => setAuthError(e), []);

  const loadList = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const res = await fetchLeads(initData);
        setItems(res.items);
        setListError(false);
        setNow(Date.now());
        // Перший показ: якщо нових немає — одразу «В роботі», щоб не дивитись на порожнечу.
        if (!tabTouched.current) {
          tabTouched.current = true;
          if (!res.items.some((i) => i.status === "new")) {
            setTab(res.items.some((i) => TAB_OF[i.status] === "work") ? "work" : "all");
          }
        }
        if (manual) haptic("success");
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403 || e.code === "bot-not-configured")) {
          return setAuthError(e);
        }
        setListError(true);
        if (manual) toast("error", "Не вдалося оновити — перевірте інтернет");
      } finally {
        if (manual) setRefreshing(false);
      }
    },
    [initData, toast],
  );

  useEffect(() => {
    void loadList();
    const tick = () => {
      if (document.visibilityState === "visible") void loadList();
    };
    const t = setInterval(tick, LIST_POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [loadList]);

  // «5 хв тому» і «чекає 12 хв» мають іти й без нових даних.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const openLead = useCallback((id: string) => {
    listScroll.current = window.scrollY;
    setOpenId(id);
    window.scrollTo(0, 0);
  }, []);

  const closeLead = useCallback(() => {
    setOpenId(null);
    requestAnimationFrame(() => window.scrollTo(0, listScroll.current));
  }, []);

  // Кнопка «Назад» у шапці Telegram — лише на картці.
  useEffect(() => (openId ? bindBackButton(wa, closeLead) : undefined), [wa, openId, closeLead]);

  // Зміна в картці — одразу в списку (а повний список підтягнеться наступним оновленням).
  const onChanged = useCallback(
    (d: TgLeadDetail) => {
      setItems((prev) =>
        prev?.map((it) =>
          it.id === d.lead.id
            ? {
                ...it,
                status: d.lead.status,
                value: d.order ? d.order.total : d.lead.value,
                order: d.order ? { status: d.order.status, total: d.order.total } : it.order,
              }
            : it,
        ) ?? prev,
      );
    },
    [],
  );

  const authNotice = useMemo(() => {
    if (!authError) return null;
    if (authError.status === 403) {
      const id = authError.userId ? String(authError.userId) : null;
      return (
        <Notice
          icon="🔒"
          title="Немає доступу"
          text={
            <>
              Цей розділ — для менеджерів TT MAX. Передайте власнику свій Telegram ID, щоб він додав вас у
              список.
              {id && <span className="mt-4 block font-mono text-[22px] font-bold text-ink">{id}</span>}
            </>
          }
          action={
            id ? (
              <button
                type="button"
                onClick={async () => {
                  if (await copyText(id)) toast("ok", "ID скопійовано");
                }}
                className="rounded-full bg-accent px-5 py-2.5 font-bold text-[#0A0C10]"
              >
                Скопіювати ID
              </button>
            ) : null
          }
        />
      );
    }
    if (authError.code === "bot-not-configured") {
      return <Notice icon="🛠" title="Бот не налаштований" text="На сервері немає токена бота. Зверніться до розробника." />;
    }
    return (
      <Notice
        icon="⏳"
        title="Сесія застаріла"
        text="Застосунок відкритий надто довго. Закрийте його й відкрийте знову з бота — це займе секунду."
        action={
          <button type="button" onClick={() => wa.close()} className="rounded-full bg-accent px-5 py-2.5 font-bold text-[#0A0C10]">
            Закрити
          </button>
        }
      />
    );
  }, [authError, toast, wa]);

  if (authNotice) return authNotice;

  return (
    <>
      <div className={openId ? "hidden" : undefined}>
        {listError && !items ? (
          <Notice
            icon="📡"
            title="Немає звʼязку"
            text="Не вдалося завантажити заявки. Перевірте інтернет і спробуйте ще раз."
            action={
              <button
                type="button"
                onClick={() => void loadList(true)}
                className="rounded-full bg-accent px-5 py-2.5 font-bold text-[#0A0C10]"
              >
                Спробувати ще раз
              </button>
            }
          />
        ) : (
          <LeadList
            items={items}
            now={now}
            refreshing={refreshing}
            onRefresh={() => void loadList(true)}
            onOpen={openLead}
            tab={tab}
            onTab={(t) => {
              tabTouched.current = true;
              setTab(t);
            }}
          />
        )}
      </div>
      {openId && <LeadDetail initData={initData} id={openId} now={now} onChanged={onChanged} onAuthError={onAuthError} />}
    </>
  );
}
