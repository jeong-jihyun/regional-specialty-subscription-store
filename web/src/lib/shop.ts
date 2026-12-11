"use client";
// 5단계: 장바구니(로그인 전엔 이 기기, 로그인하면 계정으로 합침) · 1회 주문 · 배송지 변경 호출
import type { User } from "@supabase/supabase-js";
import { supabaseBrowser } from "./supabase/client";
import { addDays, dow, type PayMethod, type Sub } from "./subscription";

export type ProductLite = { id: string; name: string; weight: string; price: number; shippingFee: number; emoji: string; tone: string; cycles: string[]; image?: string };
export type CartLine = { product_id: string; qty: number };
export const MAX_CART_QTY = 10;
const KEY = "sj-cart";
const EVT = "sj-cart-change";

function readLocal(): CartLine[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => x?.product_id && x.qty > 0) : []; } catch { return []; }
}
function writeLocal(v: CartLine[]) {
  try { if (v.length) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* 저장 못 하면 화면에서만 유지 */ }
}
const notify = () => { try { window.dispatchEvent(new Event(EVT)); } catch { /* 무시 */ } };
export const onCartChange = (fn: () => void) => { window.addEventListener(EVT, fn); return () => window.removeEventListener(EVT, fn); };

/** 장바구니 읽기. 로그인 상태면 기기에 담아 둔 것을 계정으로 옮긴 뒤 계정 장바구니를 돌려준다. */
export async function loadCart(user: User | null | undefined): Promise<CartLine[]> {
  if (!user) return readLocal();
  const sb = supabaseBrowser();
  const local = readLocal();
  if (local.length) {
    const { data: cur } = await sb.from("store_cart_items").select("product_id, qty");
    const have = new Map((cur ?? []).map((r) => [r.product_id as string, r.qty as number]));
    const rows = local.map((l) => ({ user_id: user.id, product_id: l.product_id, qty: Math.min(MAX_CART_QTY, (have.get(l.product_id) ?? 0) + l.qty) }));
    const { error } = await sb.from("store_cart_items").upsert(rows);
    if (!error) writeLocal([]);
  }
  const { data, error } = await sb.from("store_cart_items").select("product_id, qty").order("updated_at");
  return error ? local : (data as CartLine[]);
}

export async function setCartQty(user: User | null | undefined, productId: string, qty: number) {
  qty = Math.max(0, Math.min(MAX_CART_QTY, qty));
  if (!user) {
    const v = readLocal().filter((x) => x.product_id !== productId);
    writeLocal(qty ? [...v, { product_id: productId, qty }] : v);
  } else {
    const sb = supabaseBrowser();
    if (qty) await sb.from("store_cart_items").upsert({ user_id: user.id, product_id: productId, qty, updated_at: new Date().toISOString() });
    else await sb.from("store_cart_items").delete().eq("product_id", productId);
  }
  notify();
}

export async function addToCart(user: User | null | undefined, productId: string, add = 1) {
  const cur = (await loadCart(user)).find((x) => x.product_id === productId)?.qty ?? 0;
  await setCartQty(user, productId, cur + add);
  return Math.min(MAX_CART_QTY, cur + add);
}

/** 1회 구매 배송비: 한 상자로 묶어 보내므로 담은 상품 중 가장 큰 배송비 1번 (서버와 같은 규칙) */
export const oneTimeFee = (p: ProductLite) => (p.shippingFee > 0 ? p.shippingFee : 3000);
export function cartTotals(lines: CartLine[], products: Record<string, ProductLite>) {
  let items = 0, ship = 0;
  for (const l of lines) { const p = products[l.product_id]; if (!p) continue; items += p.price * l.qty; ship = Math.max(ship, oneTimeFee(p)); }
  return { items, ship, total: items + ship };
}
/** 1회 출고 예정일: 오늘+2일 이후 첫 화~토 (서버와 같은 규칙) */
export function oneTimeShipDate(today: string) {
  let d = addDays(today, 2); while ([0, 1].includes(dow(d))) d = addDays(d, 1); return d;
}

export type Order = {
  id: string; code: string; items: { product_id: string; name: string; weight: string; price: number; qty: number }[];
  items_total: number; shipping_fee: number; amount: number; discount?: number; coupon_code?: string | null; ship_date: string; pay_method: PayMethod;
  status: "paid" | "canceled"; address: { label: string; recipient: string; addr1?: string }; created_at: string; canceled_at: string | null;
};
const missing = (e: { code?: string; message?: string }) => ["42P01", "PGRST202", "PGRST205", "42883"].includes(e.code ?? "") || /could not find/i.test(e.message ?? "");
const msg = (e: { code?: string; message?: string }) => (missing(e) ? "주문 기능을 준비 중이에요. (서버 설정 전)" : e.message || "처리하지 못했어요. 다시 시도해 주세요.");

export async function placeOrder(lines: CartLine[], addressId: string, pay: PayMethod, coupon?: string) {
  const { data, error } = await supabaseBrowser().rpc("store_place_order", { p_items: lines, p_address: addressId, p_pay_method: pay, p_agree: true, p_coupon: coupon ?? null });
  if (error) return { error: msg(error) };
  notify();
  return { done: (Array.isArray(data) ? data[0] : data) as { code: string; amount: number; ship_date: string } };
}
export async function loadOrders(): Promise<{ list: Order[]; error: string }> {
  const { data, error } = await supabaseBrowser().from("store_orders").select("*").order("created_at", { ascending: false }).limit(50);
  return error ? { list: [], error: msg(error) } : { list: data as Order[], error: "" };
}
export async function cancelOrder(id: string) {
  const { error } = await supabaseBrowser().rpc("store_cancel_order", { p_id: id });
  return error ? msg(error) : "";
}
export async function changeSubAddress(id: string, addressId: string, scope: "once" | "always") {
  const { data, error } = await supabaseBrowser().rpc("store_change_sub_address", { p_id: id, p_address: addressId, p_scope: scope });
  return error ? { error: msg(error) } : { sub: data as Sub };
}
