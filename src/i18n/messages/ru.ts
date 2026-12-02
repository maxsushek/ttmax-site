import type { Messages } from "./types";
// Строки доставки — з config/delivery.ts (ті самі, що на /delivery, у розмітці й фіді).
import { DELIVERY_DAYS as D, daysLabel } from "@/config/delivery";

export const ru: Messages = {
  meta: {
    title: "Магазин настольного тенниса Butterfly — накладки, основания",
    titleTemplate: "%s | Butterfly UA",
    description:
      "TTMAX — магазин инвентаря для настольного тенниса: накладки Tenergy и Dignics, основания Viscaria и Timo Boll. ✓ Оригинал Butterfly ✓ Доставка по Украине",
    keywords: [
      "Butterfly",
      "Butterfly Украина",
      "Tenergy",
      "Dignics",
      "Rozena",
      "Viscaria",
      "Hadrawshield",
      "настольный теннис",
      "пинг-понг",
      "основания",
      "накладки",
      "мячи",
      "ракетки",
      "TTMAX",
    ],
  },
  nav: {
    rackets: "Готовые ракетки",
    bases: "Основания",
    rubbers: "Накладки",
    apparel: "Одежда",
    balls: "Мячи",
    tables: "Столы",
    accessories: "Аксессуары",
    brands: "Коллекции",
    blog: "Блог",
    cart: "Корзина",
    catalog: "Каталог",
    contactUs: "Связаться",
  },
  hero: {
    badge: "Официальный Butterfly в Украине",
    title1: "НАСТОЛЬНЫЙ ТЕННИС",
    title2: "BUTTERFLY УКРАИНА",
    subtitle:
      "Tenergy, Dignics, Rozena, Viscaria и ещё {brandsCount}+ коллекций. 100% оригинал. Доставка по всей Украине.",
    brandsAccent: "{brandsCount}+ коллекций",
    ctaPrimary: "Смотреть каталог",
    ctaSecondary: "Подобрать инвентарь",
    stats: {
      products: "Моделей Butterfly",
      brands: "Коллекций",
      experience: "Год основания",
    },
    scroll: "scroll",
  },
  categories: {
    kicker: "Каталог Butterfly",
    titleMuted: "Всё для",
    titleAccent: "игры",
    seeAll: "Весь каталог",
    cta: "Смотреть",
    productsCount: "{count} товаров",
    items: {
      bases: { label: "Основания", desc: "Viscaria, Timo Boll, Hadraw и другие" },
      rubbers: { label: "Накладки", desc: "Tenergy, Dignics, Rozena" },
      apparel: { label: "Одежда", desc: "Butterfly Wear — форма и обувь" },
      balls: { label: "Мячи", desc: "3 звезды ITTF и тренировочные G40+" },
    },
  },
  products: {
    kicker: "Популярное",
    titleMuted: "Хиты",
    titleAccent: "Butterfly",
    seeAll: "Весь Butterfly",
    viewProduct: "Подробнее",
    addToCart: "В корзину",
    added: "Добавлено",
    categories: {
      base: "Основание",
      rubber: "Накладка",
      ball: "Мяч",
      apparel: "Одежда",
      shoes: "Обувь",
      accessory: "Аксессуар",
      bag: "Сумка/чехол",
      net: "Сетка",
    },
    badges: {
      hit: "Хит",
      new: "Новинка",
      sale: "Скидка",
    },
  },
  brands: {
    kicker: "Коллекции Butterfly",
    title: "Инвентарь Butterfly для любого уровня",
    productsCount: "{count} товаров",
  },
  trustBar: {
    delivery: "Доставка Новой Почтой",
    returns: "14 дней на возврат",
    secure: "Безопасная оплата",
    // ⚠️ НЕ возвращать «Рейтинг 4.9/5» — см. комментарий в ua.ts: отзывов нет.
    rating: "100% оригинал",
  },
  cta: {
    kicker: "Подбор инвентаря",
    title1: "Не знаешь,",
    title2: "что выбрать?",
    subtitle:
      "Расскажи о стиле игры и уровне — подберём оптимальную связку Butterfly под твою технику.",
    form: {
      name: "Имя",
      phone: "Телефон",
      email: "Email",
      submit: "Получить консультацию",
      submitting: "Отправляем…",
      success: "Спасибо! Мы свяжемся с вами в течение 24 часов.",
      // После текста LeadForm ставит номер магазина — поэтому двоеточие.
      error: "Что-то пошло не так. Попробуйте ещё раз или позвоните нам:",
      note: "Без спама · Ответ в течение 24 часов",
    },
  },
  faq: {
    kicker: "FAQ",
    title: "Частые вопросы",
    items: [
      {
        q: "Чем Tenergy отличается от Dignics?",
        a: "Dignics — новое поколение накладок Butterfly с технологией Spring Sponge X: ещё больше вращения и контроля, чем у Tenergy, при схожей скорости. Tenergy 05 по-прежнему остаётся бестселлером — идеальный баланс цены и результата.",
      },
      {
        q: "Как выбрать основание Butterfly?",
        a: "Для атаки берите карбоновые (Viscaria, Timo Boll ALC, Ovtcharov Innerforce ALC). Для контроля — 5-слойные деревянные (Korbel, Primorac). Для обороны — Hadrawshield или Joo Sae Hyuk.",
      },
      {
        q: "Как проверить оригинальность товара?",
        a: "Все товары ввозим официально. На накладках Butterfly есть голограмма, на основаниях — серийный номер. Гарантируем 100% оригинал — вернём деньги, если что-то не так.",
      },
      {
        q: "Есть ли доставка по Украине?",
        a: "Да, отправляем Новой Почтой и Укрпочтой по всей Украине. Заказы от {freeShippingThreshold} грн — доставка бесплатно.",
      },
      {
        q: "Можно ли вернуть товар?",
        a: "Да, в течение 14 дней с момента получения при условии сохранения товарного вида и упаковки.",
      },
    ],
  },
  cart: {
    title: "Корзина",
    empty: "Корзина пуста.",
    emptyHint: "Добавьте товары из каталога.",
    itemsCount:
      "{count, plural, =1{# товар} =2{# товара} =3{# товара} =4{# товара} other{# товаров}}",
    subtotal: "Подытог",
    delivery: "Доставка",
    free: "Бесплатно",
    total: "Итого",
    freeShipFrom: "До бесплатной доставки",
    freeShipReached: "🎉 Бесплатная доставка!",
    checkout: "Оформить заказ",
    continueShopping: "Продолжить покупки",
    remove: "Удалить из корзины",
    decrease: "Уменьшить количество",
    increase: "Увеличить количество",
    trust: {
      payment: "Безопасная оплата",
      delivery: "Доставка по Украине",
      returns: "14 дней",
    },
  },
  checkout: {
    title: "Оформление заказа",
    secureCheckout: "Безопасная оплата",
    summary: "Ваш заказ",
    steps: {
      delivery: "Доставка",
      payment: "Оплата",
      confirm: "Подтверждение",
    },
    delivery: {
      method: "Способ доставки",
      contact: "Контактные данные",
      // ⚠️ В подписях намеренно НЕТ суммы: цену рисует CheckoutForm из computeShipping.
      np: { label: "Новая Почта", sub: `${daysLabel(D.np, "ru")} · отделение или почтомат` },
      ukrposhta: { label: "Укрпочта", sub: `${daysLabel(D.ukrposhta, "ru")} · отделение` },
      pickup: { label: "Самовывоз", sub: "Харьков · забрать в магазине" },
      fields: {
        fullName: "Имя и фамилия",
        // Див. коментар у ua.ts: підказки зі словом «Например», щоб не читались як заповнені поля.
        fullNamePlaceholder: "Например, Иван Петренко",
        phone: "Номер телефона",
        email: "Email",
        emailPlaceholder: "Например, ivan@gmail.com",
        city: "Город",
        cityPlaceholder: "Например, Киев",
        npBranch: "Отделение или почтомат НП",
        npBranchPlaceholder: "Номер или адрес",
        ukrBranch: "Отделение Укрпочты",
        ukrBranchPlaceholder: "Индекс или адрес",
      },
      // Самовивіз: куди їхати (адреса — та сама, що на сторінці «Оплата» й у підвалі) і що буде далі.
      pickupTitle: "Самовывоз в Харькове",
      pickupNote: "{address}. После оформления позвоним и договоримся о времени.",
      totalWithDelivery: "Итого с доставкой",
      totalFreeDelivery: "Итого · доставка бесплатная",
      // Те саме формулювання, що на картці товару (DeliveryPaymentInfo) і на сторінці «Оплата».
      payNote: "Оплата при получении — без предоплаты",
      payNotePickup: "Оплата на месте — наличными или картой",
      optional: "необязательно",
      trustNote: "Ваши данные защищены. Не передаём третьим лицам.",
      next: "Далее — Оплата",
    },
    payment: {
      method: "Способ оплаты",
      apple: { label: "Apple Pay / Google Pay", sub: "Мгновенная оплата одним касанием" },
      cod: { label: "Оплата при получении", sub: "Наложенный платёж у перевозчика" },
      // Подпись для самовывоза: там платят в магазине, а не наложенным платежом.
      codPickup: "Наличными или картой в магазине",
      card: { label: "Банковская карта", sub: "Visa / Mastercard · онлайн" },
      cardNum: "Номер карты",
      cardExp: "Срок действия",
      cardCvv: "CVV / CVC",
      cardTrust: "SSL-шифрование. Данные карты не сохраняются.",
      next: "Далее — Подтверждение",
    },
    confirm: {
      // См. комментарий в ua.ts: согласие через действие, а не через галочку.
      agreement: "Оформляя заказ, вы соглашаетесь с {terms} и {privacy}.",
      agreementTerms: "условиями использования",
      agreementPrivacy: "политикой конфиденциальности",
      // Див. ua.ts: поклейка безкоштовна за рішенням власника 24.11.2026.
      commentAdd: "Добавить комментарий к заказу",
      commentLabel: "Комментарий к заказу",
      commentHint: "Например: позвоните после 18:00",
      glue: "Поклеить накладки на основание — бесплатно",
      glueNote: "Какую накладку на какую сторону — уточним при звонке.",
      submit: "Оформить заказ",
    },
    // Див. ua.ts: правила промокоду — рішення власника 02.12.2026.
    promo: {
      add: "У меня есть промокод",
      hint: "Не действует на готовые ракетки (у них уже −10 %) и товары по акции.",
      label: "Промокод",
      placeholder: "Введите код",
      apply: "Применить",
      checking: "Проверяем…",
      remove: "Убрать",
      applied: "Промокод {code}: −{percent} %",
      discount: "Скидка по промокоду",
      errors: {
        format: "Промокод — латинские буквы и цифры, от 3 знаков.",
        invalid: "Такого промокода нет или он уже не действует.",
        expired: "Срок действия промокода истёк.",
        noEligible:
          "Промокод не действует на товары в корзине: готовые ракетки и акционные товары уже со скидкой.",
        unavailable:
          "Не удалось проверить промокод. Попробуйте ещё раз или назовите его менеджеру при звонке.",
        tooMany: "Слишком много попыток. Попробуйте через минуту.",
      },
      dropped:
        "Промокод перестал действовать — сумму обновили. Проверьте её и оформите заказ ещё раз.",
    },
    success: {
      title: "Заказ оформлен!",
      orderNumber: "Номер заказа:",
      // Див. ua.ts: замовлення підтверджуємо дзвінком, листів сайт не надсилає.
      callNote: "Позвоним на {phone}, чтобы подтвердить заказ.",
      shopPhone: "Наш номер:",
      deliveryNote: `Отправим в течение ${daysLabel(D.handling, "ru", true)} и пришлём номер ТТН.`,
      pickupNote: "Заодно договоримся о времени самовывоза.",
      back: "Вернуться в магазин",
    },
    edit: "Изменить",
  },
  validators: {
    fullNameEmpty: "Укажите имя и фамилию",
    nameEmpty: "Укажите имя",
    phoneEmpty: "Укажите номер телефона",
    cityEmpty: "Укажите город",
    npBranchEmpty: "Укажите отделение или почтомат",
    ukrBranchEmpty: "Укажите индекс или адрес отделения",
    fullName: "Добавьте фамилию — она нужна, чтобы получить посылку",
    // Див. ua.ts: без переліку кодів операторів.
    phone: "Проверьте номер. Пример: +38 (067) 123-45-67",
    email: "Проверьте email или оставьте поле пустым",
    cityTooShort: "Слишком коротко",
    cardNum: "Нужно 16 цифр",
    cardExp: "Формат MM/ГГ",
    cardExpired: "Карта просрочена",
    cardCvv: "3–4 цифры",
    agreement: "Необходимо согласие",
  },
  footer: {
    tagline: "Официальный Butterfly в Украине. by TTMAX — работаем с 2026 года.",
    // ⚠️ Ключа phone тут БІЛЬШЕ НЕМА — див. коментар у ua.ts: номер не є перекладом
    // і береться з contact.phoneDisplay, з того самого джерела, що й посилання tel:.
    columns: {
      catalog: "Каталог",
      brands: "Коллекции",
      info: "Информация",
    },
    // ⚠️ Порядок должен совпадать с catalogSlugs в Footer.tsx (мапится по индексу).
    catalogLinks: ["Ракетки", "Основания", "Накладки", "Мячи", "Столы", "Одежда", "Обувь", "Чехлы", "Сетки", "Аксессуары"],
    infoLinks: ["О нас", "Блог", "Отзывы", "Доставка", "Оплата", "Возврат", "Контакты"],
    privacy: "Конфиденциальность",
    terms: "Соглашение",
    copyright: "©2026 TTMAX · Butterfly UA. Все права защищены.",
  },
  common: {
    open: "Открыть",
    close: "Закрыть",
    loading: "Загрузка…",
    menu: "Меню",
    expand: "Развернуть",
    collapse: "Свернуть",
    language: "Язык",
  },
};
