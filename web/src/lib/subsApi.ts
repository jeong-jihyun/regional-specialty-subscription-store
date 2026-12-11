import { supabaseBrowser } from "./supabase/client";
import type { Sub } from "./subscription";

const NOT_READY = "구독 기능을 준비 중이에요. (서버 설정 전)";
const missing = (e: { code?: string; message?: string }) =>
  ["42P01", "PGRST202", "PGRST205", "42883"].includes(e.code ?? "") || /could not find the function/i.test(e.message ?? "");

/** 내 구독 (서버에서 지난 회차를 넘긴 뒤 돌려줌). 4단계 함수가 없으면 표만 읽는다. */
export async function loadMySubs(): Promise<{ list: Sub[]; error: string }> {
  const sb = supabaseBrowser();
  const r = await sb.rpc("store_my_subscriptions");
  if (!r.error) return { list: (r.data ?? []) as Sub[], error: "" };
  if (!missing(r.error)) return { list: [], error: "구독 목록을 불러오지 못했어요. 새로고침해 주세요." };
  const t = await sb.from("store_subscriptions").select("*").order("created_at", { ascending: false });
  if (t.error) return { list: [], error: missing(t.error) ? NOT_READY : "구독 목록을 불러오지 못했어요. 새로고침해 주세요." };
  return { list: (t.data ?? []) as Sub[], error: "" };
}

export type ManageArgs = { action: "change" | "skip" | "pause" | "resume" | "cancel"; cycle?: string; qty?: number; weeks?: number; reason?: string };
export async function manageSub(id: string, a: ManageArgs): Promise<{ sub?: Sub; error?: string }> {
  const { data, error } = await supabaseBrowser().rpc("store_manage_subscription", {
    p_id: id, p_action: a.action, p_cycle: a.cycle ?? null, p_qty: a.qty ?? null, p_weeks: a.weeks ?? null, p_reason: a.reason ?? null,
  });
  if (error) return { error: missing(error) ? "구독 관리 기능을 준비 중이에요. (서버 설정 전)" : error.message || "처리하지 못했어요. 다시 시도해 주세요." };
  return { sub: data as Sub };
}

export type SubEvent = { id: number; kind: string; detail: Record<string, string | number | boolean>; created_at: string };
export async function loadEvents(id: string): Promise<SubEvent[]> {
  const { data, error } = await supabaseBrowser().from("store_subscription_events").select("id,kind,detail,created_at")
    .eq("subscription_id", id).order("created_at", { ascending: false }).limit(20);
  return error ? [] : (data as SubEvent[]);
}

/** 결제 실패한 회차를 다른 수단으로 다시 결제(모의) */
export async function retryPayment(id: string, method: string): Promise<{ sub?: Sub; error?: string }> {
  const { data, error } = await supabaseBrowser().rpc("store_retry_payment", { p_id: id, p_method: method });
  if (error) return { error: missing(error) ? "다시 결제 기능을 준비 중이에요. (서버 설정 전)" : error.message || "결제하지 못했어요. 다시 시도해 주세요." };
  return { sub: data as Sub };
}

export type Delay = { kind: "sub" | "order"; ref_id: string; ship_date: string; reason: string };
/** 내 배송 지연 안내 (운영자가 적은 사유) */
export async function loadDelays(): Promise<Delay[]> {
  const { data, error } = await supabaseBrowser().from("store_ship_delays").select("kind,ref_id,ship_date,reason");
  return error ? [] : (data as Delay[]);
}

/** 재입고 알림 신청 여부 / 신청·취소 */
export async function restockState(productId: string): Promise<boolean> {
  const { data } = await supabaseBrowser().from("store_restock_alerts").select("product_id").eq("product_id", productId).is("notified_at", null).maybeSingle();
  return !!data;
}
export async function setRestock(productId: string, on: boolean): Promise<{ on?: boolean; error?: string }> {
  const { data, error } = await supabaseBrowser().rpc("store_restock_request", { p_product: productId, p_on: on });
  if (error) return { error: missing(error) ? "재입고 알림을 준비 중이에요. (서버 설정 전)" : error.message || "처리하지 못했어요." };
  return { on: data as boolean };
}
