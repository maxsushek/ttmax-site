export type Messages = {
  meta: {
    title: string;
    titleTemplate: string;
    description: string;
    keywords: string[];
  };
  nav: {
    rackets: string;
    bases: string;
    rubbers: string;
    apparel: string;
    balls: string;
    tables: string;
    accessories: string;
    brands: string;
    blog: string;
    cart: string;
    catalog: string;
    contactUs: string;
  };
  hero: {
    badge: string;
    title1: string;
    title2: string;
    subtitle: string;
    brandsAccent: string;
    ctaPrimary: string;
    ctaSecondary: string;
    stats: {
      products: string;
      brands: string;
      experience: string;
    };
    scroll: string;
  };
  categories: {
    kicker: string;
    titleMuted: string;
    titleAccent: string;
    seeAll: string;
    cta: string;
    productsCount: string;
    items: {
      bases: { label: string; desc: string };
      rubbers: { label: string; desc: string };
      apparel: { label: string; desc: string };
      balls: { label: string; desc: string };
    };
  };
  products: {
    kicker: string;
    titleMuted: string;
    titleAccent: string;
    seeAll: string;
    viewProduct: string;
    addToCart: string;
    added: string;
    categories: {
      base: string;
      rubber: string;
      ball: string;
      apparel: string;
      shoes: string;
      accessory: string;
      bag: string;
      net: string;
    };
    badges: {
      hit: string;
      new: string;
      sale: string;
    };
  };
  brands: {
    kicker: string;
    title: string;
    productsCount: string;
  };
  trustBar: {
    delivery: string;
    returns: string;
    secure: string;
    rating: string;
  };
  cta: {
    kicker: string;
    title1: string;
    title2: string;
    subtitle: string;
    form: {
      name: string;
      phone: string;
      email: string;
      submit: string;
      submitting: string;
      success: string;
      error: string;
      note: string;
    };
  };
  faq: {
    kicker: string;
    title: string;
    items: ReadonlyArray<{ q: string; a: string }>;
  };
  cart: {
    title: string;
    empty: string;
    emptyHint: string;
    itemsCount: string;
    subtotal: string;
    delivery: string;
    free: string;
    total: string;
    freeShipFrom: string;
    freeShipReached: string;
    checkout: string;
    continueShopping: string;
    remove: string;
    decrease: string;
    increase: string;
    trust: {
      payment: string;
      delivery: string;
      returns: string;
    };
  };
  checkout: {
    title: string;
    secureCheckout: string;
    summary: string;
    steps: {
      delivery: string;
      payment: string;
      confirm: string;
    };
    delivery: {
      method: string;
      contact: string;
      np: { label: string; sub: string };
      ukrposhta: { label: string; sub: string };
      pickup: { label: string; sub: string };
      fields: {
        fullName: string;
        fullNamePlaceholder: string;
        phone: string;
        email: string;
        emailPlaceholder: string;
        city: string;
        cityPlaceholder: string;
        npBranch: string;
        npBranchPlaceholder: string;
        /** Укрпошта: індекс або адреса відділення (окреме поле, не «Відділення НП»). */
        ukrBranch: string;
        ukrBranchPlaceholder: string;
      };
      /** Самовивіз: замість полів адреси — заголовок і пояснення, що буде далі. */
      pickupTitle: string;
      /** Містить {address} — адресу магазину (siteConfig.addressDisplay). */
      pickupNote: string;
      /** Рядок над кнопкою «Далі» на телефоні: сума з доставкою (підсумок там видно лише на 3-му кроці). */
      totalWithDelivery: string;
      totalFreeDelivery: string;
      /**
       * Як платити — над кнопкою «Далі». ⚠️ Показувати лише коли оплата при отриманні —
       * єдиний спосіб (config/payment.ts): з онлайн-оплатою «без передоплати» стане неправдою.
       */
      payNote: string;
      payNotePickup: string;
      optional: string;
      trustNote: string;
      next: string;
    };
    payment: {
      method: string;
      apple: { label: string; sub: string };
      cod: { label: string; sub: string };
      /** Підпис до «оплати при отриманні», коли обрано самовивіз (платять у магазині). */
      codPickup: string;
      card: { label: string; sub: string };
      cardNum: string;
      cardExp: string;
      cardCvv: string;
      cardTrust: string;
      next: string;
    };
    confirm: {
      /** Речення зі згодою; містить плейсхолдери {terms} і {privacy}. */
      agreement: string;
      agreementTerms: string;
      agreementPrivacy: string;
      /** Згорнуте поле коментаря: текст кнопки, що його розкриває. */
      commentAdd: string;
      commentLabel: string;
      /** Приклад побажання — підпис під кнопкою й підказка в самому полі. */
      commentHint: string;
      /** Галочка поклейки (кошик з основою й накладкою) і рядок під нею. */
      glue: string;
      glueNote: string;
      submit: string;
    };
    /** Промокод на кроці підтвердження (02.12.2026, lib/promo). */
    promo: {
      /** Згорнуте поле: текст кнопки, що його розкриває. */
      add: string;
      /** Правило знижки: під кнопкою, під полем і біля застосованого коду. */
      hint: string;
      label: string;
      placeholder: string;
      apply: string;
      checking: string;
      remove: string;
      /** Застосований код; плейсхолдери {code} і {percent}. */
      applied: string;
      /** Рядок знижки в підсумку. */
      discount: string;
      errors: {
        format: string;
        invalid: string;
        expired: string;
        noEligible: string;
        unavailable: string;
        tooMany: string;
      };
      /** Код перестав діяти між «Застосувати» й «Оформити» (409 від /api/orders). */
      dropped: string;
    };
    success: {
      title: string;
      orderNumber: string;
      /**
       * Як підтвердимо замовлення; містить {phone} — номер, на який зателефонують.
       * ⚠️ Замовлення підтверджують ДЗВІНКОМ (рішення власника 23.11.2026). Листів сайт не
       * надсилає — не повертати сюди «підтвердження надішлемо на e-mail».
       */
      callNote: string;
      /** Підпис перед номером магазину на екрані успіху («Наш номер:»). */
      shopPhone: string;
      deliveryNote: string;
      /** Для самовивозу замість deliveryNote: «відправимо й надішлемо ТТН» тут неправда. */
      pickupNote: string;
      back: string;
    };
    edit: string;
  };
  validators: {
    /** Порожні обов'язкові поля — кожне своїм текстом, а не чотири однакові «Обов'язкове поле». */
    fullNameEmpty: string;
    nameEmpty: string;
    phoneEmpty: string;
    cityEmpty: string;
    npBranchEmpty: string;
    ukrBranchEmpty: string;
    /** Ім'я одним словом там, де потрібне й прізвище (доставка перевізником). */
    fullName: string;
    phone: string;
    email: string;
    cityTooShort: string;
    cardNum: string;
    cardExp: string;
    cardExpired: string;
    cardCvv: string;
    agreement: string;
  };
  footer: {
    tagline: string;
    // ⚠️ Ключа phone тут свідомо НЕМА. Номер телефону — не переклад: він однаковий для обох
    // мов і має єдине джерело (site_settings → siteConfig.phoneDisplay). Коли він жив тут,
    // підпис у підвалі розходився з посиланням tel:, бо посилання вже бралось із налаштувань,
    // а підпис — зі словника. Не повертати.
    columns: {
      catalog: string;
      brands: string;
      info: string;
    };
    catalogLinks: ReadonlyArray<string>;
    infoLinks: ReadonlyArray<string>;
    privacy: string;
    terms: string;
    copyright: string;
  };
  common: {
    open: string;
    close: string;
    loading: string;
    menu: string;
    expand: string;
    collapse: string;
    language: string;
  };
};
