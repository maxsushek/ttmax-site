// src/lib/media/get.ts
// Единый кешируемый источник картинок для витрины.
// Одним запросом читает всю таблицу entity_media и отдаёт map "type:slug" → EntityMedia[].
// Кеш инвалидируется тегом MEDIA_TAG при загрузке/удалении (мгновенное обновление без передеплоя).
import { unstable_cache } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { noClient, queryFailed } from "@/lib/supabase/load-failure";
import { buildMemo } from "@/lib/supabase/build-memo";
import type { EntityMedia, EntityType } from "./types";

export const MEDIA_TAG = "entity-media";

/** Карта картинок: ключ "type:slug" → список изображений. */
export type EntityMediaMap = Record<string, EntityMedia[]>;

type Row = {
  id: string;
  entity_type: EntityType;
  entity_slug: string;
  public_id: string;
  width: number | null;
  height: number | null;
  alt: string | null;
  sort: number | null;
};

/**
 * ⚠️ Порожня карта картинок — це НЕ безпечний фолбек, а тиха катастрофа.
 *
 * Від неї залежить `isPhotolessHidden`: товар без рядка в entity_media вважається
 * «поки без фото» і ховається з лістингу, з sitemap і йде в noindex. Тому збірка,
 * у якої не було доступу до Supabase, збирає САЙТ БЕЗ ЖОДНОГО ФОТО і з порожніми
 * категоріями — і виглядає при цьому успішною. Саме так вийшло на локальному
 * сухому прогоні: /odyag і /myachi зібрались порожніми, хоч на проді там 47 і 7 карток.
 *
 * Тому на Vercel збій — виняток і на білді, і в рантаймі (supabase/load-failure.ts).
 * Раніше рантайм був мʼяким («краще без свіжих фото, ніж 500»), але з revalidate: false
 * порожня карта лягла б у кеш назавжди. Локально — фолбек із попередженням нижче.
 */
function localNoClient(): EntityMediaMap {
  if (process.env.NEXT_PHASE === "phase-production-build" && process.env.VERCEL !== "1") {
    console.warn(
      `\n⚠️  [media] немає клієнта Supabase.\n` +
        `   ЛОКАЛЬНА ЗБІРКА БЕЗ ФОТО: товари odyag/myachi сховаються, категорії\n` +
        `   зберуться порожніми, Product-розмітка піде без image. Не робити з цього\n` +
        `   артефакту висновків про прод — там дані інші.\n`,
    );
  }
  return noClient("media", {});
}

async function loadAll(): Promise<EntityMediaMap> {
  const client = getSupabaseServerClient(); // anon-чтение (политика public select)
  if (!client) return localNoClient();
  const db = client as unknown as SupabaseClient;

  /**
   * ⚠️ ЧИТАЄМО ПОСТОРІНКОВО. Supabase (PostgREST) віддає за один запит НЕ БІЛЬШЕ 1000 рядків
   * і мовчки обрізає решту — без помилки. Поки фото було менше тисячі, один запит працював.
   * Коли таблиця перевалила за 1000 (вересень 2026, на момент виправлення — 1160 рядків),
   * сайт почав губити хвости галерей: рядки йдуть за sort, тож відрізались кадри №8 і далі
   * в усіх товарів — 160 фото зникли з сайту непомітно. Помітили на сумці Kitami: у базі
   * 9 фото, на сторінці 7.
   *
   * ⚠️ Гірший сценарій, від якого це теж захищає: коли рядків стане достатньо, обріжуться й
   * ГОЛОВНІ фото (sort 0) — і товари зникнуть із лістингу та підуть у noindex як «без фото».
   */
  const PAGE = 1000;
  const data: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data: chunk, error } = await db
      .from("entity_media")
      // Лише потрібні сайту поля: created_at і format вітрина не читає, а з ними відповідь
      // (~1800 рядків, кожен деплой) важча приблизно на пʼяту частину.
      .select("id, entity_type, entity_slug, public_id, width, height, alt, sort")
      .order("sort", { ascending: true })
      // Другий ключ — щоб порядок був ОДНОЗНАЧНИЙ. При однакових sort (фото, вставлені
      // SQL-ом зі значенням за замовчуванням) Postgres вільний віддавати рядки як завгодно:
      // галерея переставлялась би, а «головне» фото (перше) могло б мінятись саме по собі —
      // разом з og:image, картинкою в лістингу й байтами сторінки (зайвий ISR-запис).
      // Для посторінкового читання однозначний порядок ще й обовʼязковий: інакше рядки
      // на межі сторінок дублювались би або губились.
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error || !chunk) {
      queryFailed("media", `entity_media: ${error?.message ?? "порожня відповідь"}`);
    }
    data.push(...(chunk as Row[]));
    if (chunk.length < PAGE) break;
  }

  const map: EntityMediaMap = {};
  for (const r of data) {
    const item: EntityMedia = {
      id: r.id,
      entityType: r.entity_type,
      entitySlug: r.entity_slug,
      publicId: r.public_id,
      format: null,
      width: r.width ?? null,
      height: r.height ?? null,
      alt: r.alt ?? null,
      sort: r.sort ?? 0,
    };
    const key = `${item.entityType}:${item.entitySlug}`;
    (map[key] ??= []).push(item);
  }
  return map;
}

/**
 * ⚠️ БУМПНУТИ ВЕРСІЮ В КЛЮЧІ ПРИ ПРАВЦІ entity_media НАПРЯМУ ЧЕРЕЗ SQL.
 *
 * Та сама пастка, що і в content/get.ts: Data Cache на Vercel спільний для деплоїв, тож
 * редеплой його НЕ скидає. Запис в обхід адмінки (яка кличе revalidateTag(MEDIA_TAG))
 * лишається невидимим до години — фото вже в БД, а сторінка далі малює порожню галерею.
 * Інкремент версії = гарантований промах = свіже читання з БД на першому ж запиті.
 *
 * v2: додано фото 5 клеїв Free Chack / Free Chack Pro II (залиті власником у Cloudinary,
 * рядки entity_media проставлені SQL-ом).
 * v3: + Free Chack Pro II 500 ml.
 * v4: + Free Chack 500 ml (avif; поле format ніде не читається, лише зберігається).
 * v5: + Freechack PRO 37 ml.
 * v6: + усі 3 сітки (Elite Clip, Europa, National League) — категорія закрита повністю.
 * v7: + 2 мʼячі (Training Ball 40+ 6шт, S40+ 3* ITTF 3шт).
 * v8: + 4 фото чохла BG Case (усі розфарбування в одній галереї). Власник залив їх
 *     сам через веб-інтерфейс Cloudinary, тому public_id лежать у КОРЕНІ й мають
 *     випадкові імена (2026-09-05_21.44.52_c7ao1p тощо), а не ttmax/product/<slug>/NN.
 *     Для рендера це байдуже — cldUrl бере public_id як є.
 * v9: + 6 кадрів Omar Assar Innerforce ZLC (1000×1000, теж залиті власником, теж у корені).
 *     Старе фото 550×550 ЛИШИЛОСЬ у галереї — це інший ракурс, а не дубль (силуети
 *     збігаються лише на 0.84 при 0.98 у контрольному тесті «той самий кадр»), тож
 *     видаляти його не було за що. Воно пішло в кінець сортуванням, першим став
 *     кадр 1000 px — з нього ж беруться og:image, Product-розмітка й картка лістингу.
 * v10: + 71 фото на 13 карток «Чохли та сумки» (Kitami, Kashiwa, Tokai, Logo 2019 Oval,
 *     Kibako). Джерело — офіційний дистриб'ютор Butterfly Adria і pingpong.ee, залиті
 *     скриптом у ttmax/product/<slug>/NN. Рюкзак Kashiwa свідомо пропущено: у прайсі
 *     постачальника його не було в наявності.
 * v11: читання посторінково (обріз PostgREST на 1000 рядків — див. loadAll). Кеш v10
 *     зберіг ОБРІЗАНУ карту, тому ключ міняємо: інакше виправлення не видно до години.
 * v12: «Чохли та сумки» закрито повністю — +108 фото на решту 37 карток (Yasyo, Otomo,
 *     Kanoy, Kaban, Black Line, Sendai, Tabi, Logo 2019, Easy/Cell/Full Hard/1950, рюкзак
 *     Kashiwa). Джерела — офіційні файли Butterfly з дзеркал дилерів (Butterfly KSA,
 *     vsenastolnitenis.cz, RevSpin, Tees Sport, pingpong.ee, sporttrend24), кожне звірене
 *     з моделлю. Рядки вставлено SQL-ом 29.09; на проді вони з'явились і без бампу (revalidate
 *     3600), бамп лише гарантує свіже читання на першому запиті нового деплою.
 * v13: «Одяг» і «Взуття» — +461 фото на 121 картку (30.09). Уся європейська лінійка
 *     2015–2025, зокрема зняті моделі (Yao, Xero, Kido, Kisa, Kitao, Tori, Shiro…): офіційні
 *     файли з vsenastolnitenis.cz (архів «akční nabídka»), Butterfly Adria, Tees Sport, KSA,
 *     pingpong.ee. Розфарбування — в одній галереї (рішення власника). Без фото лишились
 *     6 карток: Groovy чорні й сині, Ukraine, Suribu, Koba, кепка 1950.
 *     Того ж дня: «Аксесуари» +54 фото на 35 карток (рушники, торцеві стрічки, очищувачі,
 *     пляшки, губки) і 2 мʼячі (Easy Ball 120, Master Quality 72). Без фото: Free Chack 30 ml,
 *     пляшка Borussia. Решта каталогу (накладки, основи, сітки, стіл) вже була з фото.
 * v14: кеш без таймера (revalidate: false) і збій бази — виняток замість порожньої карти.
 *
 * ⚠️ БЕЗ ТАЙМЕРА SQL-ПРАВКА НЕ ПІДТЯГНЕТЬСЯ САМА — ні за годину, ні взагалі. Після вставки
 * фото SQL-ом: або кнопка «Скинути кеш фото» в адмінці (/api/admin/revalidate-media →
 * revalidateTag), або бамп версії тут + деплой. Кнопка дешевша: деплой — повний перезапис
 * ISR-кешу всього сайту.
 */
// v15: вузький select (без created_at і format) + один запит на процес збірки (build-memo).
// v16: + 6 офіційних кадрів нової основи Lim Jonghoon Advance (30.11.2026): файли butterfly-global
//      /en/products/item/37411_0N.jpg → ttmax/product/lim-jonghoon-advance/00–05, рядки entity_media — SQL-ом.
// v17: + 9 офіційних кадрів Timo Boll 30th Anniversary Edition (30.11.2026): 37271_02–10.jpg (лопать, зріз,
//      ручка G-Fless, FL, фотокнига, коробка) → ttmax/product/timo-boll-anniversary-wood/02–10, sort 2–10;
//      старий кадр (sort 1) лишився першим — це той самий ракурс, що й офіційний 37271_01.
//
// ⚠️ unstable_cache викликається на КОЖНІЙ сторінці — саме так сторінка отримує тег MEDIA_TAG,
// за яким її скидає кнопка «Скинути кеш фото». Мемо стоїть ВСЕРЕДИНІ: економить лише сам запит.
export const getMediaMap = unstable_cache(() => buildMemo("media", loadAll), ["entity-media-map-v17"], {
  tags: [MEDIA_TAG],
  // false — див. [...segments]/page.tsx: таймер = перегенерації = ISR-записи.
  revalidate: false,
});

/** Главное (первое по сортировке) изображение сущности или null. */
export function pickPrimary(
  map: EntityMediaMap,
  type: EntityType,
  slug: string,
): EntityMedia | null {
  return map[`${type}:${slug}`]?.[0] ?? null;
}

/** Все изображения сущности. */
export function pickAll(
  map: EntityMediaMap,
  type: EntityType,
  slug: string,
): EntityMedia[] {
  return map[`${type}:${slug}`] ?? [];
}
