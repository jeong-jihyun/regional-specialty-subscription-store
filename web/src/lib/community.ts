"use client";
// 6단계: 리뷰 · 문의 · 쿠폰 · 알림함
import { supabaseBrowser } from "./supabase/client";
import { won } from "./catalog";

const sb = () => supabaseBrowser();
const missing = (e: { code?: string; message?: string }) => ["42P01", "PGRST202", "PGRST205", "42883"].includes(e.code ?? "") || /could not find/i.test(e.message ?? "");
const msg = (e: { code?: string; message?: string }) => (missing(e) ? "준비 중인 기능이에요. (서버 설정 전)" : e.message || "처리하지 못했어요. 다시 시도해 주세요.");

export type Review = { id: string; product_id: string; user_id: string; author_name: string; rating: number; body: string; created_at: string; updated_at: string };
export async function loadReviews(productId: string) {
  const { data, error } = await sb().from("store_reviews").select("*").eq("product_id", productId).order("created_at", { ascending: false }).limit(50);
  return error ? [] : (data as Review[]);
}
export async function writeReview(productId: string, rating: number, body: string) {
  const { error } = await sb().rpc("store_write_review", { p_product: productId, p_rating: rating, p_body: body });
  return error ? msg(error) : "";
}
export async function deleteReview(id: string) {
  const { error } = await sb().from("store_reviews").delete().eq("id", id);
  return error ? msg(error) : "";
}

export type Inquiry = { id: string; author_name: string; title: string; body: string | null; is_secret: boolean; mine?: boolean; answer: string | null; answered_at: string | null; created_at: string; kind?: string; category?: string; product_id?: string | null };
export async function loadProductInquiries(productId: string) {
  const { data, error } = await sb().rpc("store_product_inquiries", { p_product: productId });
  return error ? [] : (data as Inquiry[]);
}
export async function loadMyInquiries() {
  const { data, error } = await sb().from("store_inquiries").select("*").order("created_at", { ascending: false }).limit(50);
  return error ? { list: [] as Inquiry[], error: msg(error) } : { list: data as Inquiry[], error: "" };
}
export async function ask(a: { kind: "product" | "personal"; productId?: string; category?: string; title: string; body: string; secret?: boolean }) {
  const { error } = await sb().rpc("store_ask", { p_kind: a.kind, p_product: a.productId ?? null, p_category: a.category ?? "기타", p_title: a.title, p_body: a.body, p_secret: !!a.secret });
  return error ? msg(error) : "";
}

export type Coupon = { id: string; code: string; title: string; kind: "percent" | "amount"; value: number; max_discount: number | null; min_amount: number; target: "first_sub" | "order"; expires_at: string; used_at: string | null };
export async function loadMyCoupons() {
  const { data, error } = await sb().rpc("store_my_coupons");
  return error ? { list: [] as Coupon[], error: msg(error) } : { list: data as Coupon[], error: "" };
}
export async function claimCoupon(code: string) {
  const { data, error } = await sb().rpc("store_claim_coupon", { p_code: code });
  return error ? { error: msg(error) } : { title: data as string };
}
export const benefit = (c: Coupon) => (c.kind === "percent" ? `${c.value}%${c.max_discount ? ` (최대 ${won(c.max_discount)})` : ""}` : won(c.value));
/** 쓸 수 있는 쿠폰과 할인 금액 (서버와 같은 계산, 표시용) */
export function usable(list: Coupon[], target: Coupon["target"], amount: number) {
  const now = Date.now();
  return list.filter((c) => c.target === target && !c.used_at && new Date(c.expires_at).getTime() > now && amount >= c.min_amount);
}
export function discountOf(c: Coupon | undefined, amount: number) {
  if (!c) return 0;
  let d = c.kind === "percent" ? Math.floor((amount * c.value) / 100) : c.value;
  if (c.max_discount) d = Math.min(d, c.max_discount);
  return Math.min(d, amount);
}

export type Notice = { id: string; kind: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string };
const NEVT = "sj-notice-change";
export const onNoticeChange = (fn: () => void) => { window.addEventListener(NEVT, fn); return () => window.removeEventListener(NEVT, fn); };
export async function loadNotices() {
  const { data, error } = await sb().rpc("store_my_notifications");
  return error ? { list: [] as Notice[], error: msg(error) } : { list: data as Notice[], error: "" };
}
export async function readAllNotices() { await sb().rpc("store_read_notifications"); try { window.dispatchEvent(new Event(NEVT)); } catch { /* 무시 */ } }
export async function unreadCount() {
  const { data, error } = await sb().rpc("store_unread_count");
  return error ? 0 : (data as number);
}
