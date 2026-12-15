// src/components/tg-app/api.ts
// Запити мини-застосунку до /api/tg/*: кожен несе підписаний Telegram рядок initData.
import type {
  TgError,
  TgLeadDetail,
  TgLeadsResponse,
  TgNewSale,
  TgPatch,
  TgProduct,
  TgPurchaseInput,
  TgPurchasePatch,
  TgPurchasesResponse,
  TgSalesResponse,
} from "@/lib/tg-app/types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public userId?: number,
  ) {
    super(code);
  }
}

async function call<T>(initData: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      cache: "no-store",
      headers: {
        Authorization: `tma ${initData}`,
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(0, "network");
  }
  const json = (await res.json().catch(() => null)) as (T & Partial<TgError>) | null;
  if (!res.ok || !json) throw new ApiError(res.status, json?.error ?? "unknown", json?.userId);
  return json;
}

export const fetchLeads = (initData: string) => call<TgLeadsResponse>(initData, "/api/tg/leads");

export const fetchLead = (initData: string, id: string) =>
  call<TgLeadDetail>(initData, `/api/tg/leads/${id}`);

export const searchProducts = (initData: string, q: string, signal?: AbortSignal) =>
  call<{ items: TgProduct[] }>(initData, `/api/tg/products?q=${encodeURIComponent(q)}`, {
    signal,
  }).then((r) => r.items);

export const patchLead = (initData: string, id: string, patch: TgPatch) =>
  call<TgLeadDetail>(initData, `/api/tg/leads/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

export const fetchSales = (initData: string) => call<TgSalesResponse>(initData, "/api/tg/sales");

export const createSale = (initData: string, sale: TgNewSale) =>
  call<TgSalesResponse & { id: string }>(initData, "/api/tg/sales", {
    method: "POST",
    body: JSON.stringify(sale),
  });

export const fetchPurchases = (initData: string) =>
  call<TgPurchasesResponse>(initData, "/api/tg/purchases");

export const createPurchase = (initData: string, p: TgPurchaseInput) =>
  call<TgPurchasesResponse & { id: string }>(initData, "/api/tg/purchases", {
    method: "POST",
    body: JSON.stringify(p),
  });

export const patchPurchase = (initData: string, id: string, patch: TgPurchasePatch) =>
  call<TgPurchasesResponse>(initData, `/api/tg/purchases/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

export const deletePurchase = (initData: string, id: string) =>
  call<TgPurchasesResponse>(initData, `/api/tg/purchases/${id}`, { method: "DELETE" });

/** Курс НБУ (грн за 1 €/$) на дату — для підказки у формі; null — НБУ не відповів. */
export const fetchRate = (
  initData: string,
  cc: "EUR" | "USD",
  date: string,
  signal?: AbortSignal,
) =>
  call<{ rate: number | null }>(initData, `/api/tg/purchases?rate=${cc}&date=${date}`, {
    signal,
  }).then((r) => r.rate);
