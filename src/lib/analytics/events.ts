import { pushDataLayer } from "./gtm";
import { fbqTrack, metaEventName } from "./meta-pixel";
import { gtagConversion } from "./google-ads";
import { phCapture } from "./posthog";
import type { AnalyticsEvent, AnalyticsItem } from "./types";

/**
 * Не дублюємо в PostHog: page_view і scroll_depth він збирає сам ($pageview, $pageleave з
 * глибиною прокрутки), conversion — дубль lead_form_submit / purchase.
 */
const POSTHOG_SKIP: ReadonlySet<string> = new Set(["page_view", "scroll_depth", "conversion"]);

type EcommerceEvent = Extract<
  AnalyticsEvent,
  {
    name:
      | "view_item"
      | "add_to_cart"
      | "remove_from_cart"
      | "view_cart"
      | "begin_checkout"
      | "add_shipping_info"
      | "add_payment_info"
      | "purchase";
  }
>;

const ECOMMERCE_EVENTS: ReadonlySet<string> = new Set<EcommerceEvent["name"]>([
  "view_item",
  "add_to_cart",
  "remove_from_cart",
  "view_cart",
  "begin_checkout",
  "add_shipping_info",
  "add_payment_info",
  "purchase",
]);

/** Додаткові поля кроків оформлення — GA4 і PostHog отримують їх під тими ж іменами. */
function stepExtras(e: EcommerceEvent): Record<string, string> {
  if (e.name === "add_shipping_info") return { shipping_tier: e.params.shippingTier };
  if (e.name === "add_payment_info") return { payment_type: e.params.paymentType };
  return {};
}

function isEcommerce(e: AnalyticsEvent): e is EcommerceEvent {
  return ECOMMERCE_EVENTS.has(e.name);
}

function ga4Items(items: AnalyticsItem[]) {
  return items.map((it) => ({
    item_id: it.id,
    item_name: it.name,
    item_brand: it.brand,
    price: it.price,
    quantity: it.quantity,
  }));
}

/**
 * Єдина точка входу для всіх подій аналітики.
 * Тихо нічого не робить, коли лічильники не налаштовані.
 */
export function trackEvent(event: AnalyticsEvent): void {
  if (typeof window === "undefined") return;

  if (isEcommerce(event)) {
    const p = event.params;
    // GA4 ecommerce через GTM dataLayer
    pushDataLayer({ ecommerce: null }); // очистити попередній ecommerce-об'єкт
    pushDataLayer({
      event: event.name,
      ecommerce: {
        currency: p.currency,
        value: p.value,
        ...(event.name === "purchase"
          ? {
              transaction_id: event.params.transactionId,
              shipping: event.params.shipping,
              coupon: event.params.coupon,
            }
          : {}),
        ...stepExtras(event),
        items: ga4Items(p.items),
      },
    });

    // Meta Pixel — стандартні події з contents
    const fbEvent = metaEventName(event.name);
    if (fbEvent) {
      fbqTrack(fbEvent, {
        content_type: "product",
        content_ids: p.items.map((i) => i.id),
        contents: p.items.map((i) => ({ id: i.id, quantity: i.quantity })),
        value: p.value,
        currency: p.currency,
      });
    }

    if (event.name === "purchase") gtagConversion(event.params.value);

    // PostHog — ті самі назви, що в GA4: воронка view_item → add_to_cart → begin_checkout → purchase.
    const single = p.items.length === 1 ? p.items[0] : undefined;
    phCapture(event.name, {
      currency: p.currency,
      value: p.value,
      ...(event.name === "purchase"
        ? { transaction_id: event.params.transactionId, shipping: event.params.shipping }
        : {}),
      ...stepExtras(event),
      items_count: p.items.reduce((s, i) => s + i.quantity, 0),
      product_ids: p.items.map((i) => i.id),
      ...(single
        ? { product_id: single.id, product_name: single.name, product_brand: single.brand }
        : {}),
    });
    return;
  }

  // Звичайні (неекомерс) події
  const params = "params" in event && event.params ? event.params : {};
  if (!POSTHOG_SKIP.has(event.name)) phCapture(event.name, params);
  pushDataLayer({ event: event.name, ...params });

  const fbEvent = metaEventName(event.name);
  if (fbEvent) fbqTrack(fbEvent, params);

  if (event.name === "conversion") gtagConversion(event.params.value);
}
