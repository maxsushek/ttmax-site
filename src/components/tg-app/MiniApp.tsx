"use client";
// src/components/tg-app/MiniApp.tsx — мини-застосунок CRM у Telegram (/tg).
//
// Звідки відкривають:
//  • кнопка «📱 Картка клієнта» під заявкою в чаті → /tg?lead=<id> — одразу картка;
//  • кнопка меню «CRM» біля поля вводу (бот ставить її сам) → список.
// Дані — ті самі таблиці, що в CRM: зміни звідти видно тут за 15–30 с (опитування, поки
// екран відкритий), а зміни звідси — одразу в CRM і в картці в чаті.
//
// Перехід «картка у списку → екран клієнта» — View Transitions API: картка «розгортається»
// в шапку клієнта. Де API немає (старі WebView), — звичайна поява збоку.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { TgLeadDetail, TgLeadItem, TgPurchase } from "@/lib/tg-app/types";
import { ApiError, fetchLeads, searchProducts } from "./api";
import { PINK, TAB_OF, dueToday, type Tab } from "./format";
import { IconBag, IconChat, IconTruck } from "./icons";
import { LeadDetail } from "./LeadDetail";
import { LeadList } from "./LeadList";
import { PurchaseForm, Purchases } from "./Purchases";
import { NewSale, Sales } from "./Sales";
import { bindBackButton, copyText, haptic, setupWebApp, webApp, type WebApp } from "./telegram";
import { Notice, PinkButton, ToastProvider, useToast } from "./ui";

const LIST_POLL_MS = 30_000;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

type Boot = { wa: WebApp; initData: string; startLead: string | null } | "waiting" | "no-telegram";

/** Вкладки нижньої панелі й форми, що відкриваються з них. */
type Tab3 = "leads" | "sales" | "purchases";
type View = Tab3 | "new-sale" | "purchase-form";

/** Заявка, з якою відкрили: ?lead=<uuid> (кнопка під карткою) або startapp=lead_<uuid> (посилання t.me). */
function startLeadId(wa: WebApp): string | null {
  const q = new URLSearchParams(window.location.search).get("lead");
  const fromQuery = q && UUID_RE.test(q) ? UUID_RE.exec(q)?.[0] : null;
  const sp = wa.initDataUnsafe?.start_param ?? "";
  const fromStart = UUID_RE.exec(sp)?.[0] ?? null;
  return (fromQuery ?? fromStart ?? null)?.toLowerCase() ?? null;
}

type DocVT = Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };

/**
 * Зміна екрана з анімацією. hero — елемент, який «перетікає» в шапку іншого екрана
 * (на час переходу отримує view-transition-name, потім знімаємо: 150 імен у списку гальмували б).
 */
function transition(update: () => void, hero: HTMLElement | null): boolean {
  const doc = document as DocVT;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!doc.startViewTransition || reduce) {
    update();
    return false;
  }
  if (hero) hero.style.viewTransitionName = "tg-hero";
  const vt = doc.startViewTransition(() => {
    if (hero) hero.style.viewTransitionName = "";
    flushSync(update);
  });
  void vt.finished.finally(() => {
    if (hero) hero.style.viewTransitionName = "";
  });
  return true;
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
        title="Відкрийте з Telegram"
        text={
          <>
            Це CRM для менеджерів TT-MAX. Відкрийте її кнопкою <b className="text-white">CRM</b> у
            чаті з ботом або кнопкою <b className="text-white">Картка клієнта</b> під заявкою.
          </>
        }
      />
    );
  }
  return <Workspace wa={boot.wa} initData={boot.initData} startLead={boot.startLead} />;
}

function Workspace({
  wa,
  initData,
  startLead,
}: {
  wa: WebApp;
  initData: string;
  startLead: string | null;
}) {
  const toast = useToast();
  const [items, setItems] = useState<TgLeadItem[] | null>(null);
  const [me, setMe] = useState("");
  const [openId, setOpenId] = useState<string | null>(startLead);
  const [preview, setPreview] = useState<TgLeadItem | null>(null);
  const [animated, setAnimated] = useState(false);
  const [tab, setTab] = useState<Tab>("new");
  const tabTouched = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [authError, setAuthError] = useState<ApiError | null>(null);
  const [listError, setListError] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const listScroll = useRef(0);
  // Нижня панель: «Заявки» (воронка), «Продажі» (виручка й дохід), «Закупки» (що їде від
  // постачальника); new-sale і purchase-form — форми.
  const [view, setView] = useState<View>("leads");
  const [salesReload, setSalesReload] = useState(0);
  const [purchasesReload, setPurchasesReload] = useState(0);
  // Закупка у формі: null — нова.
  const [editPurchase, setEditPurchase] = useState<TgPurchase | null>(null);

  const search = useCallback(
    (q: string, signal: AbortSignal) => searchProducts(initData, q, signal),
    [initData],
  );

  const onAuthError = useCallback((e: ApiError) => setAuthError(e), []);

  const loadList = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const res = await fetchLeads(initData);
        setItems(res.items);
        setMe(res.me.name);
        setListError(false);
        setNow(Date.now());
        // Перший показ: якщо нових немає — одразу «В роботі», щоб не дивитись на порожнечу.
        if (!tabTouched.current) {
          tabTouched.current = true;
          if (!res.items.some((i) => i.status === "new")) {
            const now = Date.now();
            setTab(
              res.items.some((i) => dueToday(i, now))
                ? "today"
                : res.items.some((i) => TAB_OF[i.status] === "work")
                  ? "work"
                  : "done",
            );
          }
        }
        if (manual) haptic("success");
      } catch (e) {
        if (
          e instanceof ApiError &&
          (e.status === 401 || e.status === 403 || e.code === "bot-not-configured")
        ) {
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

  const openLead = useCallback((item: TgLeadItem) => {
    listScroll.current = window.scrollY;
    const card = document.querySelector<HTMLElement>(`[data-lead-id="${item.id}"]`);
    const vt = transition(() => {
      setPreview(item);
      setOpenId(item.id);
      window.scrollTo(0, 0);
    }, card);
    setAnimated(vt);
  }, []);

  // З вкладки «Продажі»: шапку показуємо одразу, якщо заявка є в завантаженому списку.
  const openById = useCallback(
    (id: string) => {
      const item = items?.find((i) => i.id === id);
      if (item) return openLead(item);
      listScroll.current = window.scrollY;
      const card = document.querySelector<HTMLElement>(`[data-lead-id="${id}"]`);
      setAnimated(
        transition(() => {
          setPreview(null);
          setOpenId(id);
          window.scrollTo(0, 0);
        }, card),
      );
    },
    [items, openLead],
  );

  const switchView = useCallback((v: Tab3) => {
    haptic("select");
    setView(v);
    window.scrollTo(0, 0);
  }, []);

  const closeLead = useCallback(() => {
    const id = openId;
    const hero = document.querySelector<HTMLElement>("[data-hero]");
    const doc = document as DocVT;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (doc.startViewTransition && hero && !reduce) {
      // Назад: шапка клієнта «згортається» в свою картку в списку.
      hero.style.viewTransitionName = "tg-hero";
      const vt = doc.startViewTransition(() => {
        hero.style.viewTransitionName = "";
        flushSync(() => {
          setOpenId(null);
          setPreview(null);
        });
        window.scrollTo(0, listScroll.current);
        const card = id ? document.querySelector<HTMLElement>(`[data-lead-id="${id}"]`) : null;
        if (card) card.style.viewTransitionName = "tg-hero";
      });
      void vt.finished.finally(() => {
        document
          .querySelectorAll<HTMLElement>("[data-lead-id]")
          .forEach((el) => (el.style.viewTransitionName = ""));
      });
    } else {
      setOpenId(null);
      setPreview(null);
      requestAnimationFrame(() => window.scrollTo(0, listScroll.current));
    }
    haptic("select");
    // Дохід чи склад могли змінитись у картці — перечитати суми продажів.
    setSalesReload((n) => n + 1);
  }, [openId]);

  const closeNewSale = useCallback(() => {
    setView("sales");
    window.scrollTo(0, 0);
  }, []);

  const openPurchaseForm = useCallback((p: TgPurchase | null) => {
    setEditPurchase(p);
    setView("purchase-form");
    window.scrollTo(0, 0);
  }, []);

  const closePurchaseForm = useCallback(() => {
    setView("purchases");
    setPurchasesReload((n) => n + 1);
    window.scrollTo(0, 0);
  }, []);

  // Кнопка «Назад» у шапці Telegram — на картці й у формах.
  useEffect(() => {
    if (openId) return bindBackButton(wa, closeLead);
    if (view === "new-sale") return bindBackButton(wa, closeNewSale);
    if (view === "purchase-form") return bindBackButton(wa, closePurchaseForm);
    return undefined;
  }, [wa, openId, closeLead, view, closeNewSale, closePurchaseForm]);

  // Зміна в картці — одразу в списку (а повний список підтягнеться наступним оновленням).
  const onChanged = useCallback((d: TgLeadDetail) => {
    setItems(
      (prev) =>
        prev?.map((it) =>
          it.id === d.lead.id
            ? {
                ...it,
                status: d.lead.status,
                manager: d.lead.manager,
                value: d.order ? d.order.total : d.lead.value,
                order: d.order
                  ? { status: d.order.status, total: d.order.total, flow: d.order.flow }
                  : it.order,
              }
            : it,
        ) ?? prev,
    );
  }, []);

  const authNotice = useMemo(() => {
    if (!authError) return null;
    if (authError.status === 403) {
      const id = authError.userId ? String(authError.userId) : null;
      return (
        <Notice
          title="Немає доступу"
          text={
            <>
              Цей розділ — для менеджерів TT-MAX. Передайте власнику свій Telegram ID, щоб він додав
              вас.
              {id && (
                <span className="tg-num mt-6 block text-[28px] font-light tracking-[0.12em] text-white">
                  {id}
                </span>
              )}
            </>
          }
          action={
            id ? (
              <PinkButton
                onClick={async () => {
                  if (await copyText(id)) toast("ok", "ID скопійовано");
                }}
              >
                Скопіювати ID
              </PinkButton>
            ) : null
          }
        />
      );
    }
    if (authError.code === "bot-not-configured") {
      return (
        <Notice
          title="Бот не налаштований"
          text="На сервері немає токена бота. Зверніться до розробника."
        />
      );
    }
    return (
      <Notice
        title="Сесія застаріла"
        text="Застосунок відкритий надто довго. Закрийте його й відкрийте знову з бота — це займе секунду."
        action={<PinkButton onClick={() => wa.close()}>Закрити</PinkButton>}
      />
    );
  }, [authError, toast, wa]);

  if (authNotice) return authNotice;

  const newCount = items?.filter((i) => i.status === "new").length ?? 0;

  return (
    <>
      {view === "sales" && (
        <div className={openId ? "hidden" : undefined}>
          <Sales
            initData={initData}
            now={now}
            reload={salesReload}
            onOpen={openById}
            onNew={() => {
              setView("new-sale");
              window.scrollTo(0, 0);
            }}
            onAuthError={onAuthError}
          />
        </div>
      )}
      {view === "new-sale" && !openId && (
        // Без обгортки з анімацією transform: вона ламає position:fixed у панелі кнопок форми.
        <div>
          <NewSale
            initData={initData}
            search={search}
            onCancel={closeNewSale}
            onDone={() => {
              setSalesReload((n) => n + 1);
              closeNewSale();
              void loadList();
            }}
            onAuthError={onAuthError}
          />
        </div>
      )}
      {view === "purchases" && !openId && (
        <Purchases
          initData={initData}
          now={now}
          reload={purchasesReload}
          onNew={() => openPurchaseForm(null)}
          onEdit={openPurchaseForm}
          onAuthError={onAuthError}
        />
      )}
      {view === "purchase-form" && !openId && (
        // Без обгортки з анімацією transform: вона ламає position:fixed у панелі кнопок форми.
        <div>
          <PurchaseForm
            key={editPurchase?.id ?? "new"}
            initData={initData}
            purchase={editPurchase}
            leads={items}
            search={search}
            onDone={closePurchaseForm}
            onCancel={closePurchaseForm}
            onAuthError={onAuthError}
          />
        </div>
      )}
      <div className={openId || view !== "leads" ? "hidden" : undefined}>
        {listError && !items ? (
          <Notice
            title="Немає звʼязку"
            text="Не вдалося завантажити заявки. Перевірте інтернет і спробуйте ще раз."
            action={<PinkButton onClick={() => void loadList(true)}>Спробувати ще раз</PinkButton>}
          />
        ) : (
          <LeadList
            items={items}
            me={me}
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
      {openId && (
        <div className={animated ? undefined : "tg-enter"}>
          <LeadDetail
            initData={initData}
            id={openId}
            preview={preview}
            now={now}
            onChanged={onChanged}
            onAuthError={onAuthError}
          />
        </div>
      )}
      {!openId && (view === "leads" || view === "sales" || view === "purchases") && (
        <BottomNav view={view} newCount={newCount} onSwitch={switchView} />
      )}
    </>
  );
}

/* ---------------- Нижня панель ---------------- */

function BottomNav({
  view,
  newCount,
  onSwitch,
}: {
  view: Tab3;
  newCount: number;
  onSwitch: (v: Tab3) => void;
}) {
  const tabs = [
    { id: "leads" as const, label: "Заявки", icon: <IconChat size={21} />, badge: newCount },
    { id: "sales" as const, label: "Продажі", icon: <IconBag size={21} />, badge: 0 },
    { id: "purchases" as const, label: "Закупки", icon: <IconTruck size={21} />, badge: 0 },
  ];
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-[#09090B]/85 backdrop-blur-xl"
      style={{
        paddingBottom: "var(--tg-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div className="mx-auto grid h-16 max-w-[560px] grid-cols-3">
        {tabs.map((t) => {
          const on = t.id === view;
          return (
            <button
              key={t.id}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => !on && onSwitch(t.id)}
              className="tg-press relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors"
              style={{ color: on ? "#fff" : "#6E6E73" }}
            >
              <span className="relative" style={{ color: on ? PINK : undefined }}>
                {t.icon}
                {t.badge > 0 && (
                  <span
                    className="tg-num absolute -right-2.5 -top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                    style={{ background: PINK }}
                  >
                    {t.badge}
                  </span>
                )}
              </span>
              {t.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
