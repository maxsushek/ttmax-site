// POST /api/telegram/webhook — сюди Telegram надсилає натискання кнопок і повідомлення.
//
// Безпека:
//  • заголовок X-Telegram-Bot-Api-Secret-Token мусить збігтися з секретом (lib/reviews/secret);
//  • дії приймаються ЛИШЕ з робочого чату: особистий чат власника (TELEGRAM_CHAT_ID) і робоча
//    група, привʼязана командою /workchat (lib/telegram/workchat.ts) — у чужому чаті бот нічого
//    не змінить.
//
// Що вміє:
//  • кнопки під відгуком: опублікувати / відхилити / спам / повернути на модерацію;
//  • Reply на повідомлення з відгуком → відповідь магазину на сайті («-» — прибрати);
//  • кнопка «⭐ Посилання на відгук» під замовленням і команда /link TT-… → персональне посилання;
//  • /crm (і /start) від менеджера в особистому чаті → кнопка меню «CRM» (мини-застосунок /tg);
//    /start lead_<id> (кнопка «📱 Картка клієнта» в групі) → кнопка відкриття цієї заявки;
//    /start від сторонньої людини → її Telegram ID, щоб передати власнику;
//  • /workchat від власника в групі → група стає робочою; в особистому чаті — назад.
//
// Завжди відповідаємо 200: інакше Telegram повторює той самий апдейт.
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { checkTelegramSecret, inviteUrl, INVITE_DAYS } from "@/lib/reviews/secret";
import { CODE_ACTION, applyModeration, applyReply, refreshMessage } from "@/lib/reviews/moderation";
import { findInviteRef, findLatestByPhone, normalizePhone, type OrderInfo } from "@/lib/reviews/purchase";
import { INVITE_VARIANTS, firstName, inviteCopy, type CopyLang } from "@/lib/reviews/invite-copy";
import { getProductBySlug } from "@/data/catalog";
import { BOT_COMMANDS, kyivTime, tg, tgEsc, type InlineKeyboard } from "@/lib/telegram/bot";
import { botIsAdmin, crmLink, isWorkChat, ownerId, setWorkGroup } from "@/lib/telegram/workchat";
import { closeLead, setLeadStatus, setOrderStatus } from "@/lib/telegram/crm";
import {
  appUrl,
  ensureCrmMenuButton,
  leadReasonsKeyboard,
  refreshLeadCard,
  sendCardByNumber,
  touchChannelsKeyboard,
} from "@/lib/telegram/cards";
import { isManager } from "@/lib/tg-app/auth";
import { LEAD_BY_CODE, LEAD_STATUS, ORDER_BY_CODE, ORDER_STATUS, leadExits } from "@/lib/crm/status";
import { CHANNEL_BY_CODE, MAX_ATTEMPTS, OUTCOME_BY_CODE, OUTCOME_LABEL } from "@/lib/crm/cadence";
import { addTouch } from "@/lib/crm/touches";
import type { ReviewRow } from "@/lib/supabase/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TgUser = { id: number; first_name?: string; last_name?: string; username?: string };
type TgMessage = {
  message_id: number;
  chat: { id: number; type?: string; title?: string };
  from?: TgUser;
  text?: string;
  reply_to_message?: { message_id: number };
  /** Група стала супергрупою — у неї новий id. */
  migrate_to_chat_id?: number;
};
type TgUpdate = {
  callback_query?: { id: string; from: TgUser; data?: string; message?: TgMessage };
  message?: TgMessage;
};

const ok = () => NextResponse.json({ ok: true });
const who = (u?: TgUser) => (u ? [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || String(u.id) : "telegram");

/** Повідомлення-запрошення для менеджера: готовий текст для клієнта + кнопки варіантів і мови. */
function buildInvite(order: OrderInfo, variant: number, lang: CopyLang): { text: string; reply_markup: InlineKeyboard } | null {
  const url = inviteUrl(order.orderNumber, lang);
  if (!url) return null;
  const products = order.slugs.map((s) => getProductBySlug(s)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const copy = inviteCopy({ lang, name: order.customerName, products, url, variant });
  const v = ((variant % INVITE_VARIANTS) + INVITE_VARIANTS) % INVITE_VARIANTS;
  const isLead = /^(L|Z)-/.test(order.orderNumber);
  const who = firstName(order.customerName);
  const l = lang === "ru" ? "r" : "u";
  const text = [
    `⭐ <b>Запрошення на відгук — ${
      isLead ? `швидке замовлення${order.orderNumber.startsWith("Z-") ? ` ${tgEsc(order.orderNumber)}` : ""}` : tgEsc(order.orderNumber)
    }</b>`,
    `${who ? `👤 ${tgEsc(who)} · ` : ""}🛒 ${tgEsc(products.map((p) => p.name.ua).join(", ") || "—")}`,
    `${lang === "ru" ? "🇷🇺 російською" : "🇺🇦 українською"} · варіант ${v + 1} з ${INVITE_VARIANTS} · посилання діє ${INVITE_DAYS} днів, відгуки за ним — «Покупець»`,
    "",
    "<b>Повідомлення</b> для Viber / Telegram — торкніться блоку, щоб скопіювати:",
    `<pre>${tgEsc(copy.full)}</pre>`,
    "",
    "<b>Коротко</b> для SMS:",
    `<pre>${tgEsc(copy.short)}</pre>`,
  ].join("\n");
  return {
    text,
    reply_markup: {
      inline_keyboard: [
        [
          { text: "🔄 Інший варіант", callback_data: `inx:${(v + 1) % INVITE_VARIANTS}:${l}:${order.orderNumber}` },
          {
            text: lang === "ru" ? "🇺🇦 Українською" : "🇷🇺 Російською",
            callback_data: `inx:${v}:${l === "u" ? "r" : "u"}:${order.orderNumber}`,
          },
        ],
      ],
    },
  };
}

/** Стартовий варіант — від номера: різні клієнти отримують різні тексти, той самий — той самий. */
const variantFor = (ref: string) => [...ref].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % INVITE_VARIANTS;

/** ref — номер замовлення (TT-…), заявка (L-uuid) або телефон (380…). */
async function sendInvite(chatId: number, ref: string, replyTo?: number): Promise<void> {
  const sb = getSupabaseServerClient({ useServiceRole: true });
  const order = !sb ? null : /^380\d{9}$/.test(ref) ? await findLatestByPhone(sb, ref) : await findInviteRef(sb, ref);
  if (!order) {
    await tg("sendMessage", {
      chat_id: chatId,
      text: /^380/.test(ref)
        ? `За номером +${tgEsc(ref)} немає замовлень чи швидких замовлень із товаром.`
        : `${/^(L|Z)-/.test(ref) ? "Заявку" : "Замовлення"} ${tgEsc(ref)} не знайдено (або закрита / без товару).`,
      reply_to_message_id: replyTo,
    });
    return;
  }
  const built = buildInvite(order, variantFor(order.orderNumber), order.locale === "ru" ? "ru" : "uk");
  if (!built) return;
  await tg("sendMessage", {
    chat_id: chatId,
    reply_to_message_id: replyTo,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...built,
  });
}

/**
 * /crm — кнопка меню «CRM» у цьому чаті (лишається назавжди, поруч із полем вводу) і повідомлення
 * з кнопкою відкриття. Меню ставимо саме для чату менеджера, а не всім: стороннім людям,
 * які напишуть боту, кнопка CRM не потрібна (та й доступу в них немає — див. lib/tg-app/auth.ts).
 */
async function sendCrmEntry(chatId: number, replyTo?: number): Promise<void> {
  const url = appUrl();
  if (!url) return;
  await tg("setChatMenuButton", { chat_id: chatId, menu_button: { type: "web_app", text: "CRM", web_app: { url } } });
  await tg("setMyCommands", { commands: BOT_COMMANDS });
  await tg("sendMessage", {
    chat_id: chatId,
    reply_to_message_id: replyTo,
    parse_mode: "HTML",
    text: [
      "📱 <b>CRM у Telegram</b>",
      "",
      "Усі заявки й замовлення: подзвонити в один дотик, змінити статус, записати суму й нотатки.",
      "Усе синхронізується з CRM на сайті й з картками в цьому чаті.",
      "",
      "Кнопка <b>CRM</b> тепер завжди внизу, біля поля вводу. Під кожною новою заявкою — «📱 Картка клієнта».",
    ].join("\n"),
    reply_markup: { inline_keyboard: [[{ text: "📱 Відкрити CRM", web_app: { url } }]] },
  });
}

/** /start lead_<id> — з кнопки «📱 Картка клієнта» в групі: там web_app заборонені. */
async function sendLeadEntry(chatId: number, leadId: string): Promise<void> {
  const url = appUrl(leadId);
  const menu = appUrl();
  if (!url || !menu) return;
  await tg("setChatMenuButton", {
    chat_id: chatId,
    menu_button: { type: "web_app", text: "CRM", web_app: { url: menu } },
  });
  await tg("sendMessage", {
    chat_id: chatId,
    text: "📱 Картка клієнта — відкрийте кнопкою нижче. Уся CRM — кнопка «CRM» біля поля вводу.",
    reply_markup: { inline_keyboard: [[{ text: "📱 Відкрити картку", web_app: { url } }]] },
  });
}

/** /start від людини без доступу: її id — щоб власник міг додати вручну, якщо не через групу. */
async function sendWhoAmI(chatId: number, userId: number): Promise<void> {
  await tg("sendMessage", {
    chat_id: chatId,
    parse_mode: "HTML",
    text: [
      `Ваш Telegram ID: <code>${userId}</code>`,
      "",
      "Щоб працювати з заявками, попросіть власника додати вас у робочу групу магазину. Потім напишіть тут /crm.",
    ].join("\n"),
  });
}

/** /workchat — лише власник: у групі робить її робочою, в особистому чаті повертає все назад. */
async function bindWorkChat(msg: TgMessage): Promise<void> {
  const chatId = msg.chat.id;
  const say = (text: string) =>
    tg("sendMessage", { chat_id: chatId, reply_to_message_id: msg.message_id, parse_mode: "HTML", text });
  if (chatId > 0) {
    const done = await setWorkGroup(null);
    await say(
      done
        ? "✅ Робочий чат — знову цей особистий: сюди йтимуть нові заявки, замовлення й відгуки. Учасники групи доступ до CRM втратили."
        : "Не вдалося зберегти — спробуйте ще раз.",
    );
    return;
  }
  if (!(await botIsAdmin(chatId))) {
    await say(
      "Спершу зробіть бота <b>адміністратором</b> цієї групи (Керування групою → Адміністратори → Додати), потім повторіть /workchat.\n\nБез цього бот не може перевірити, хто в групі, і не бачить відповідей на відгуки.",
    );
    return;
  }
  const done = await setWorkGroup(chatId);
  await say(
    done
      ? [
          "✅ <b>Ця група тепер робоча.</b>",
          "",
          "• Сюди йтимуть нові заявки, замовлення й відгуки — з кнопками етапів.",
          "• Кожен учасник групи має повний доступ до CRM: закріплена кнопка «📱 Відкрити CRM», «📱 Картка клієнта» під заявкою або /crm.",
          "• Видалите людину з групи — доступ зникне (до 10 хв).",
          "",
          "Повернути все в особистий чат — /workchat у чаті з ботом.",
        ].join("\n")
      : "Не вдалося зберегти — спробуйте ще раз.",
  );
  if (done) await sendGroupCrmEntry(chatId, undefined, true);
}

/**
 * Кнопка входу в CRM у групі. Кнопку меню «CRM» біля поля вводу й web_app Telegram дає лише
 * в особистих чатах, тож у групі — посилання на бота (crmLink); після /workchat — закріплене.
 */
async function sendGroupCrmEntry(chatId: number, replyTo?: number, pin = false): Promise<void> {
  const url = await crmLink(undefined, true);
  if (!url) return;
  const msg = await tg<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    reply_to_message_id: replyTo,
    parse_mode: "HTML",
    text: "📱 <b>CRM магазину</b> — заявки, продажі й закупки. Відкривається в особистому чаті з ботом; там же кнопка «CRM» біля поля вводу.",
    reply_markup: { inline_keyboard: [[{ text: "📱 Відкрити CRM", url }]] },
  });
  if (msg && pin) {
    await tg("pinChatMessage", {
      chat_id: chatId,
      message_id: msg.message_id,
      disable_notification: true,
    });
  }
}

/** /status TT-… | Z-… — свіжа картка з кнопками; вона й стає «живою» (її перемальовує зміна статусу). */
async function sendStatusCard(chatId: number, num: string, replyTo?: number): Promise<void> {
  const sb = getSupabaseServerClient({ useServiceRole: true });
  if (!sb) return;
  const ok = await sendCardByNumber(sb, num, replyTo);
  if (!ok) {
    await tg("sendMessage", { chat_id: chatId, reply_to_message_id: replyTo, text: `${num} не знайдено.` });
  }
}

export async function POST(request: NextRequest) {
  if (!checkTelegramSecret(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let update: TgUpdate;
  try {
    update = (await request.json()) as TgUpdate;
  } catch {
    return ok();
  }

  /* ---------- Кнопки ---------- */
  const cq = update.callback_query;
  if (cq) {
    const chatId = cq.message?.chat.id;
    if (!(await isWorkChat(chatId))) {
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Недоступно" });
      return ok();
    }
    const data = cq.data ?? "";

    if (data === "noop") {
      await tg("answerCallbackQuery", { callback_query_id: cq.id });
      return ok();
    }

    // Статус заявки (як у CRM) / статус замовлення — кнопки лишаються й перемальовуються.
    const st = /^(ls|os):([a-z]):([0-9a-f-]{36})$/.exec(data);
    if (st?.[1] && st[2] && st[3]) {
      const sb = getSupabaseServerClient({ useServiceRole: true });
      const by = `${who(cq.from)} (Telegram)`;
      let done = false;
      let label = "";
      if (sb && st[1] === "ls" && LEAD_BY_CODE[st[2]]) {
        const s = LEAD_BY_CODE[st[2]]!;
        done = await setLeadStatus(sb, st[3], s, by);
        label = LEAD_STATUS[s].label;
      } else if (sb && st[1] === "os" && ORDER_BY_CODE[st[2]]) {
        const s = ORDER_BY_CODE[st[2]]!;
        done = await setOrderStatus(sb, st[3], s, by);
        label = ORDER_STATUS[s].label;
      }
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: done ? `Статус: ${label}` : "Не вдалося змінити статус" });
      await ensureCrmMenuButton().catch(() => undefined);
      return ok();
    }

    // Закрити заявку: вихід (lx) → вибір причини (lr) → статус + причина; «← Назад» (lb).
    const cx = /^(lx|lr|lb|lt|lw):([a-z]{0,2})(\d?):([0-9a-f-]{36})$/.exec(data);
    if (cx?.[1] && cx[4] && chatId !== undefined && cq.message) {
      const sb = getSupabaseServerClient({ useServiceRole: true });
      const id = cx[4];
      const from = cx[2]?.[0] ? LEAD_BY_CODE[cx[2][0]] : undefined;
      const to = cx[2]?.[1] ? LEAD_BY_CODE[cx[2][1]] : undefined;
      let note: string | undefined;
      if (sb && cx[1] === "lx" && from && to) {
        const kb = leadReasonsKeyboard(id, from, to);
        if (kb) {
          await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: cq.message.message_id, reply_markup: kb });
          note = "Оберіть причину";
        }
      } else if (sb && cx[1] === "lr" && from && (to === "lost" || to === "unqualified")) {
        const reason = leadExits(from).find((e) => e.status === to)?.reasons[Number(cx[3])];
        const done = reason ? await closeLead(sb, id, to, reason, `${who(cq.from)} (Telegram)`) : false;
        note = done ? `Закрито: ${reason}` : "Не вдалося — статус уже змінився";
        if (!done) await refreshLeadCard(sb, id);
      } else if (sb && cx[1] === "lb") {
        await refreshLeadCard(sb, id);
      } else if (sb && cx[1] === "lw" && cx[2]) {
        // «Написав» / «Клієнт відповів» → вибір месенджера.
        const outcome = OUTCOME_BY_CODE[cx[2]];
        if (outcome === "sent" || outcome === "replied") {
          await tg("editMessageReplyMarkup", {
            chat_id: chatId,
            message_id: cq.message.message_id,
            reply_markup: touchChannelsKeyboard(id, outcome),
          });
          note = outcome === "sent" ? "Де написали?" : "Де відповів клієнт?";
        }
      } else if (sb && cx[1] === "lt" && cx[2]?.length === 2) {
        // Запис у журнал: результат + канал; наступний крок — за ритмом спроб (lib/crm/cadence.ts).
        const outcome = OUTCOME_BY_CODE[cx[2][0]!];
        const channel = CHANNEL_BY_CODE[cx[2][1]!];
        if (outcome && channel) {
          const r = await addTouch(sb, id, { channel, outcome }, `${who(cq.from)} (Telegram)`);
          note = !r.ok
            ? "Не вдалося записати"
            : `${OUTCOME_LABEL[outcome]}${r.next ? ` · далі ${kyivTime(r.next.at)}` : r.attempts >= MAX_ATTEMPTS ? " · спроб досить — можна закрити" : ""}`;
        }
      }
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: note });
      return ok();
    }

    // Посилання на відгук із повідомлення про замовлення.
    const inv = /^inv:(TT-\d{8}-\d{3,}|Z-\d{8}-\d{3,}|L-[0-9a-f-]{36})$/.exec(data);
    if (inv?.[1] && chatId !== undefined) {
      await tg("answerCallbackQuery", { callback_query_id: cq.id });
      await sendInvite(chatId, inv[1], cq.message?.message_id);
      return ok();
    }

    // Інший варіант тексту / інша мова — перемальовуємо те саме повідомлення.
    const inx = /^inx:(\d):([ur]):(TT-\d{8}-\d{3,}|Z-\d{8}-\d{3,}|L-[0-9a-f-]{36})$/.exec(data);
    if (inx?.[3] && cq.message) {
      const sb = getSupabaseServerClient({ useServiceRole: true });
      const order = sb ? await findInviteRef(sb, inx[3]) : null;
      const built = order ? buildInvite(order, Number(inx[1]), inx[2] === "r" ? "ru" : "uk") : null;
      if (built) {
        await tg("editMessageText", {
          chat_id: cq.message.chat.id,
          message_id: cq.message.message_id,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          ...built,
        });
      }
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: built ? undefined : "Не вдалося" });
      return ok();
    }

    const m = /^rv:([arsp]):([0-9a-f-]{36})$/.exec(data);
    const action = m?.[1] ? CODE_ACTION[m[1]] : undefined;
    if (!m?.[2] || !action) {
      await tg("answerCallbackQuery", { callback_query_id: cq.id });
      return ok();
    }
    const sb = getSupabaseServerClient({ useServiceRole: true });
    const row = sb ? await applyModeration(sb, m[2], action, who(cq.from)) : null;
    if (row) await refreshMessage(row);
    const toast: Record<string, string> = {
      approve: "Опубліковано на сайті",
      reject: "Відхилено",
      spam: "Позначено як спам",
      pending: "Повернуто на модерацію",
    };
    await tg("answerCallbackQuery", {
      callback_query_id: cq.id,
      text: row ? toast[action] : "Не вдалося — спробуйте ще раз",
    });
    return ok();
  }

  /* ---------- Повідомлення ---------- */
  const msg = update.message;

  // Робоча група стала супергрупою (буває, коли бота роблять адміністратором) — новий id.
  if (msg?.migrate_to_chat_id && (await isWorkChat(msg.chat.id)) && msg.chat.id < 0) {
    await setWorkGroup(msg.migrate_to_chat_id);
    return ok();
  }

  // /workchat — лише власник (у групі чи в особистому чаті з ботом).
  if (
    msg?.text &&
    msg.from &&
    String(msg.from.id) === ownerId() &&
    /^\/workchat(?:@\w+)?(?:\s|$)/i.test(msg.text.trim())
  ) {
    await bindWorkChat(msg);
    return ok();
  }

  // /crm і /start — в особистому чаті з ботом: менеджеру (власник, учасник робочої групи,
  // TELEGRAM_MANAGER_IDS) — вхід у CRM; /start lead_<id> — одразу картка; іншим — їхній ID.
  const cmd = msg?.text?.trim() ?? "";
  if (msg?.from && msg.chat.id === msg.from.id && /^\/(crm|start)(?:@\w+)?(?:\s|$)/i.test(cmd)) {
    const lead = /^\/start\s+lead_([0-9a-f-]{36})$/i.exec(cmd)?.[1];
    if (!(await isManager(msg.from.id))) await sendWhoAmI(msg.chat.id, msg.from.id);
    else if (lead) await sendLeadEntry(msg.chat.id, lead.toLowerCase());
    else await sendCrmEntry(msg.chat.id, msg.message_id);
    return ok();
  }

  if (!msg || !msg.text || !(await isWorkChat(msg.chat.id))) return ok();
  const text = msg.text.trim();

  // /crm у робочій групі — кнопка входу (у групі кнопки меню немає).
  if (msg.chat.id < 0 && /^\/crm(?:@\w+)?(?:\s|$)/i.test(text)) {
    await sendGroupCrmEntry(msg.chat.id, msg.message_id);
    return ok();
  }

  // /status TT-… або /status Z-… — картка з кнопками статусів (для старих заявок без кнопок).
  const stc = /^\/status(?:@\w+)?\s+((?:TT|Z)-\d{8}-\d{3,})/i.exec(text);
  if (stc?.[1]) {
    await sendStatusCard(msg.chat.id, stc[1].toUpperCase(), msg.message_id);
    return ok();
  }

  // /link TT-20261020-00011 або /link 0671234567 — посилання для старих замовлень і
  // швидких замовлень / консультацій (за телефоном — останній продаж цьому клієнту).
  const link = /^\/(?:link|vidguk)(?:@\w+)?\s+(.+)$/i.exec(text);
  if (link?.[1]) {
    const arg = link[1].trim();
    const num = /(TT|Z)-\d{8}-\d{3,}/i.exec(arg)?.[0]?.toUpperCase();
    const phone = num ? null : normalizePhone(arg);
    if (num || phone) {
      await sendInvite(msg.chat.id, (num ?? phone)!, msg.message_id);
    } else {
      await tg("sendMessage", {
        chat_id: msg.chat.id,
        reply_to_message_id: msg.message_id,
        text: "Формат: /link TT-20261020-00016, /link Z-20261022-00018 або /link 067 123 45 67",
      });
    }
    return ok();
  }

  // Reply на повідомлення з відгуком → відповідь магазину.
  if (msg.reply_to_message) {
    const sb = getSupabaseServerClient({ useServiceRole: true });
    if (!sb) return ok();
    const { data } = await sb
      .from("reviews")
      .select("id")
      .eq("tg_chat_id", msg.chat.id)
      .eq("tg_message_id", msg.reply_to_message.message_id)
      .maybeSingle();
    if (!data) return ok(); // reply на щось інше — не наша справа
    const remove = text === "-" || text === "—";
    const row = await applyReply(sb, (data as { id: string }).id, remove ? null : text);
    if (row) await refreshMessage(row as ReviewRow);
    await tg("sendMessage", {
      chat_id: msg.chat.id,
      reply_to_message_id: msg.message_id,
      text: !row
        ? "Не вдалося зберегти відповідь."
        : remove
          ? "🗑 Відповідь прибрано."
          : row.status === "approved"
            ? "💬 Відповідь опубліковано під відгуком."
            : "💬 Відповідь збережено — зʼявиться на сайті разом із відгуком після публікації.",
    });
  }
  return ok();
}
