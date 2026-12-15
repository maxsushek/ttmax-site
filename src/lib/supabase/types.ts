// Полный тип базы данных для типизации Supabase-клиентов.
// Покрывает таблицы leads, lead_events, admins, orders, order_items, order_events
// + views + функции + enums.
// Формат точно следует тому что ожидает @supabase/supabase-js GenericSchema.

// ─── LEADS ────────────────────────────────────────────────────────

export type LeadStatus =
  | "new"
  | "qualified"
  | "unqualified"
  | "contacted"
  | "in_progress"
  | "won"
  | "lost";

export type LeadRow = {
  id: string;
  /** Людський номер: Z-YYYYMMDD-NNNNN (заявка) або TT-… (копія замовлення). Міграція 0009. */
  lead_number: string;
  /** Повідомлення про заявку в Telegram (кнопки статусів). Міграція 0010. */
  tg_chat_id?: number | null;
  tg_message_id?: number | null;
  created_at: string;
  name: string;
  phone: string;
  email: string | null;
  source: string;
  locale: "ua" | "ru";
  attribution: Record<string, unknown>;
  status: LeadStatus;
  assigned_to: string | null;
  notes: string | null;
  qualification_reason: string | null;
  loss_reason: string | null;
  value_uah: number | null;
  qualified_at: string | null;
  contacted_at: string | null;
  in_progress_at: string | null;
  won_at: string | null;
  lost_at: string | null;
  updated_at: string;
  synced_to_google_ads_at: string | null;
  synced_to_meta_ads_at: string | null;
  /** Наступний крок (міграція 0014): що й коли робити далі; postpone — відкладено до дати. */
  next_action_at: string | null;
  next_action: NextAction | null;
  next_action_note: string | null;
  /**
   * Склад заявки (міграція 0015): що бере клієнт, кількість і ціна за одиницю, грн.
   * null — ще не правили: склад береться з форми (товар швидкого замовлення / кошик).
   * У копії замовлення не використовується — там склад у order_items.
   */
  items?: LeadItem[] | null;
  /** Дохід із продажу, грн (міграція 0016): вводить власник, буває відʼємним. Лише в базі. */
  income_uah?: number | null;
};

export type NextAction = "call" | "message" | "postpone";

/** Позиція заявки (leads.items). slug — товар каталогу; null — свій рядок менеджера. */
export type LeadItem = {
  id: string;
  slug: string | null;
  name: string;
  qty: number;
  price: number | null;
};

export type LeadInsert = {
  id?: string;
  lead_number?: string;
  tg_chat_id?: number | null;
  tg_message_id?: number | null;
  created_at?: string;
  name: string;
  phone: string;
  email?: string | null;
  source: string;
  locale: "ua" | "ru";
  attribution?: Record<string, unknown>;
  status?: LeadStatus;
  assigned_to?: string | null;
  notes?: string | null;
  qualification_reason?: string | null;
  loss_reason?: string | null;
  value_uah?: number | null;
  next_action_at?: string | null;
  next_action?: NextAction | null;
  next_action_note?: string | null;
  items?: LeadItem[] | null;
  income_uah?: number | null;
  won_at?: string | null;
};

/** Журнал контактів (міграція 0014): кожен дзвінок і повідомлення з результатом. */
export type TouchChannel = "call" | "whatsapp" | "viber" | "telegram" | "sms";
export type TouchOutcome =
  | "talked"
  | "no_answer"
  | "declined"
  | "unreachable"
  | "callback"
  | "sent"
  | "replied";

export type LeadTouchRow = {
  id: string;
  lead_id: string;
  created_at: string;
  channel: TouchChannel;
  outcome: TouchOutcome;
  changed_by: string | null;
  note: string | null;
};

export type LeadTouchInsert = {
  id?: string;
  lead_id: string;
  created_at?: string;
  channel: TouchChannel;
  outcome: TouchOutcome;
  changed_by?: string | null;
  note?: string | null;
};

/** Закупка товару (міграція 0017): що замовили, за скільки, чи приїхало. */
export type PurchaseCurrency = "UAH" | "EUR" | "USD";
export type PurchaseStatus = "ordered" | "arrived";

export type PurchaseRow = {
  id: string;
  created_at: string;
  updated_at: string;
  ordered_on: string | null;
  product_slug: string | null;
  name: string;
  variant: string | null;
  qty: number;
  price: number | null;
  currency: PurchaseCurrency;
  rate: number | null;
  price_uah: number | null;
  status: PurchaseStatus;
  arrived_on: string | null;
  lead_id: string | null;
  note: string | null;
  created_by: string | null;
  imported_from: string | null;
};

export type PurchaseInsert = {
  id?: string;
  created_at?: string;
  updated_at?: string;
  ordered_on?: string | null;
  product_slug?: string | null;
  name: string;
  variant?: string | null;
  qty?: number;
  price?: number | null;
  currency?: PurchaseCurrency;
  rate?: number | null;
  price_uah?: number | null;
  status?: PurchaseStatus;
  arrived_on?: string | null;
  lead_id?: string | null;
  note?: string | null;
  created_by?: string | null;
  imported_from?: string | null;
};

export type LeadEventRow = {
  id: string;
  lead_id: string;
  created_at: string;
  from_status: LeadStatus | null;
  to_status: LeadStatus;
  changed_by: string | null;
  reason: string | null;
  metadata: Record<string, unknown>;
};

export type LeadEventInsert = {
  id?: string;
  lead_id: string;
  created_at?: string;
  from_status?: LeadStatus | null;
  to_status: LeadStatus;
  changed_by?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown>;
};

export type AdminRow = {
  id: string;
  email: string;
  created_at: string;
  added_by: string | null;
  notes: string | null;
};

export type AdminInsert = {
  id?: string;
  email: string;
  created_at?: string;
  added_by?: string | null;
  notes?: string | null;
};

export type LeadFunnelRow = {
  day: string;
  source: string;
  total: number;
  qualified: number;
  unqualified: number;
  contacted: number;
  won: number;
  lost: number;
  revenue_uah: number;
  qual_rate_pct: number | null;
  win_rate_pct: number | null;
};

export type LeadsPendingAdsSyncRow = {
  id: string;
  created_at: string;
  qualified_at: string | null;
  source: string;
  locale: "ua" | "ru";
  value_uah: number | null;
  attribution: Record<string, unknown>;
  synced_to_google_ads_at: string | null;
  synced_to_meta_ads_at: string | null;
  gclid: string | null;
  fbclid: string | null;
  email_sha256: string | null;
  phone_sha256: string | null;
};

// ─── ORDERS ───────────────────────────────────────────────────────

export type OrderStatus =
  | "pending"
  | "processing"
  | "paid"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type DeliveryMethod = "np" | "ukrposhta" | "pickup";
/** cash — продаж наживо (замовлення, внесене вручну); на сайті цей спосіб не пропонується. */
/** prepay — передоплата, про яку менеджер домовився з клієнтом (міграція 0013); на чекауті її немає. */
export type PaymentMethod = "apple" | "cod" | "card" | "cash" | "prepay";

export type OrderRow = {
  id: string;
  order_number: string;
  /** Повідомлення про замовлення в Telegram (кнопки статусів). Міграція 0010. */
  tg_chat_id?: number | null;
  tg_message_id?: number | null;
  created_at: string;
  updated_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  locale: "ua" | "ru";
  delivery_method: DeliveryMethod;
  delivery_city: string | null;
  delivery_branch: string | null;
  payment_method: PaymentMethod;
  subtotal_uah: number;
  shipping_uah: number;
  total_uah: number;
  items_count: number;
  comment: string | null;
  agreed: boolean;
  status: OrderStatus;
  assigned_to: string | null;
  notes: string | null;
  cancel_reason: string | null;
  processing_at: string | null;
  paid_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  attribution: Record<string, unknown>;
  synced_to_google_ads_at: string | null;
  synced_to_meta_ads_at: string | null;
  /** Промокод, відсоток на момент замовлення і знижка в грн. Міграція 0012. */
  promo_code?: string | null;
  promo_percent?: number | null;
  discount_uah?: number;
};

export type OrderInsert = {
  id?: string;
  order_number?: string; // авто-генерируется DEFAULT
  tg_chat_id?: number | null;
  tg_message_id?: number | null;
  created_at?: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  locale: "ua" | "ru";
  delivery_method: DeliveryMethod;
  delivery_city?: string | null;
  delivery_branch?: string | null;
  payment_method: PaymentMethod;
  subtotal_uah: number;
  shipping_uah?: number;
  total_uah: number;
  items_count?: number;
  comment?: string | null;
  agreed?: boolean;
  status?: OrderStatus;
  assigned_to?: string | null;
  notes?: string | null;
  cancel_reason?: string | null;
  attribution?: Record<string, unknown>;
  promo_code?: string | null;
  promo_percent?: number | null;
  discount_uah?: number;
};

/** Промокоди (міграція 0012): веде власник у /admin/promo, читає лише сервер. */
export type PromoCodeRow = {
  code: string;
  percent: number;
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
};

export type PromoCodeInsert = {
  code: string;
  percent: number;
  active?: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  note?: string | null;
};

export type OrderItemRow = {
  id: string;
  order_id: string;
  created_at: string;
  product_id: string;
  brand: string;
  model: string;
  category: string | null;
  emoji: string | null;
  price_uah: number;
  qty: number;
  line_total_uah: number;
};

export type OrderItemInsert = {
  id?: string;
  order_id: string;
  created_at?: string;
  product_id: string;
  brand: string;
  model: string;
  category?: string | null;
  emoji?: string | null;
  price_uah: number;
  qty: number;
  line_total_uah: number;
};

export type OrderEventRow = {
  id: string;
  order_id: string;
  created_at: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: string | null;
  reason: string | null;
  metadata: Record<string, unknown>;
};

export type OrderEventInsert = {
  id?: string;
  order_id: string;
  created_at?: string;
  from_status?: OrderStatus | null;
  to_status: OrderStatus;
  changed_by?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown>;
};

export type OrdersFunnelRow = {
  day: string;
  utm_source: string;
  delivery_method: DeliveryMethod;
  payment_method: PaymentMethod;
  total: number;
  taken: number;
  delivered: number;
  cancelled: number;
  revenue_uah: number;
  gmv_uah: number;
  delivery_rate_pct: number | null;
};

export type OrdersPendingAdsSyncRow = {
  id: string;
  order_number: string;
  created_at: string;
  delivered_at: string | null;
  locale: "ua" | "ru";
  total_uah: number;
  attribution: Record<string, unknown>;
  synced_to_google_ads_at: string | null;
  synced_to_meta_ads_at: string | null;
  gclid: string | null;
  fbclid: string | null;
  email_sha256: string | null;
  phone_sha256: string | null;
};

// ─── REVIEWS ──────────────────────────────────────────────────────

export type ReviewStatus = "pending" | "approved" | "rejected" | "spam";

export type ReviewRow = {
  id: string;
  created_at: string;
  updated_at: string;
  kind: "product" | "store";
  product_slug: string | null;
  locale: "uk" | "ru";
  rating: number;
  author_name: string;
  author_city: string | null;
  body: string;
  phone: string | null;
  verified: boolean;
  order_number: string | null;
  source: "form" | "invite";
  status: ReviewStatus;
  moderated_at: string | null;
  moderated_by: string | null;
  reply_body: string | null;
  reply_at: string | null;
  tg_chat_id: number | null;
  tg_message_id: number | null;
  ip_hash: string | null;
  user_agent: string | null;
  flags: string[];
  meta: Record<string, unknown>;
};

export type ReviewInsert = Omit<
  ReviewRow,
  | "id"
  | "created_at"
  | "updated_at"
  | "status"
  | "moderated_at"
  | "moderated_by"
  | "reply_body"
  | "reply_at"
  | "tg_chat_id"
  | "tg_message_id"
  | "flags"
  | "meta"
  | "verified"
  | "source"
> &
  Partial<
    Pick<
      ReviewRow,
      | "status"
      | "moderated_at"
      | "moderated_by"
      | "reply_body"
      | "reply_at"
      | "tg_chat_id"
      | "tg_message_id"
      | "flags"
      | "meta"
      | "verified"
      | "source"
    >
  >;

// ─── DATABASE TYPE ────────────────────────────────────────────────

export type Database = {
  public: {
    Tables: {
      leads: {
        Row: LeadRow;
        Insert: LeadInsert;
        Update: Partial<LeadInsert>;
        Relationships: [];
      };
      lead_events: {
        Row: LeadEventRow;
        Insert: LeadEventInsert;
        Update: Partial<LeadEventInsert>;
        Relationships: [
          {
            foreignKeyName: "lead_events_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      lead_touches: {
        Row: LeadTouchRow;
        Insert: LeadTouchInsert;
        Update: Partial<LeadTouchInsert>;
        Relationships: [
          {
            foreignKeyName: "lead_touches_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      purchases: {
        Row: PurchaseRow;
        Insert: PurchaseInsert;
        Update: Partial<PurchaseInsert>;
        Relationships: [
          {
            foreignKeyName: "purchases_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      admins: {
        Row: AdminRow;
        Insert: AdminInsert;
        Update: Partial<AdminInsert>;
        Relationships: [];
      };
      orders: {
        Row: OrderRow;
        Insert: OrderInsert;
        Update: Partial<OrderInsert>;
        Relationships: [];
      };
      order_items: {
        Row: OrderItemRow;
        Insert: OrderItemInsert;
        Update: Partial<OrderItemInsert>;
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_events: {
        Row: OrderEventRow;
        Insert: OrderEventInsert;
        Update: Partial<OrderEventInsert>;
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: ReviewRow;
        Insert: ReviewInsert;
        Update: Partial<ReviewRow>;
        Relationships: [];
      };
      promo_codes: {
        Row: PromoCodeRow;
        Insert: PromoCodeInsert;
        Update: Partial<PromoCodeInsert>;
        Relationships: [];
      };
    };
    Views: {
      lead_funnel: {
        Row: LeadFunnelRow;
        Relationships: [];
      };
      leads_pending_ads_sync: {
        Row: LeadsPendingAdsSyncRow;
        Relationships: [];
      };
      orders_funnel: {
        Row: OrdersFunnelRow;
        Relationships: [];
      };
      orders_pending_ads_sync: {
        Row: OrdersPendingAdsSyncRow;
        Relationships: [];
      };
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      generate_order_number: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
    };
    Enums: {
      lead_status: LeadStatus;
      order_status: OrderStatus;
      review_status: ReviewStatus;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
