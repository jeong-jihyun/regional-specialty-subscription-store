"use client";
// 7단계: 운영자 화면 호출. 모든 쓰기는 서버 함수가 운영자인지 다시 확인한다.
import { supabaseBrowser } from "./supabase/client";

const sb = () => supabaseBrowser();
const msg = (e: { message?: string }) => e.message || "처리하지 못했어요. 다시 시도해 주세요.";

export async function isAdmin() {
  const { data, error } = await sb().rpc("store_is_admin");
  return !error && data === true;
}
export type Stats = { active_subs: number; paused_subs: number; today_ship: number; tomorrow_ship: number; open_inquiries: number; orders_7d: number; low_stock: number };
export async function loadStats() {
  const { data, error } = await sb().rpc("store_admin_stats");
  return error ? null : (data as Stats);
}

export type ShipRow = { kind: "sub" | "order"; ref_id: string; code: string; product: string; qty: number | null; recipient: string; phone: string; address: string; memo: string | null; shipped_at: string | null; hold?: string | null; delay_reason?: string | null };
export async function loadShipList(date: string) {
  const { data, error } = await sb().rpc("store_admin_ship_list", { p_date: date });
  return error ? { list: [] as ShipRow[], error: msg(error) } : { list: data as ShipRow[], error: "" };
}
export async function markShipped(r: ShipRow, date: string) {
  const { error } = await sb().rpc("store_admin_mark_shipped", { p_kind: r.kind, p_ref: r.ref_id, p_date: date });
  return error ? msg(error) : "";
}
export async function markDelayed(r: ShipRow, date: string, reason: string) {
  const { error } = await sb().rpc("store_admin_mark_delayed", { p_kind: r.kind, p_ref: r.ref_id, p_date: date, p_reason: reason });
  return error ? msg(error) : "";
}
/** 엑셀에서 바로 열리는 CSV (한글 깨짐 방지 BOM 포함) */
export function shipCsv(rows: ShipRow[], date: string) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["출고일", "구분", "번호", "상품", "수량", "받는 사람", "연락처", "주소", "배송 메모", "출고 완료", "보류·지연"];
  const body = rows.map((r) => [date, r.kind === "sub" ? "정기구독" : "1회 구매", r.code, r.product, r.qty ?? "", r.recipient, r.phone, r.address, r.memo ?? "", r.shipped_at ? "완료" : "", [r.hold, r.delay_reason].filter(Boolean).join(" / ")].map(esc).join(","));
  return "﻿" + [head.map(esc).join(","), ...body].join("\r\n");
}

export type AdminProduct = {
  id: string; name: string; region_id: string; category_id: string; producer_id: string; weight: string; price: number; shipping_fee: number;
  free_shipping_note: string | null; cycles: string[]; summary: string; storage: string; popular: boolean; active: boolean; stock: number; sort: number; image_url?: string | null;
};
export async function loadAdminProducts() {
  const { data, error } = await sb().from("store_products").select("*").order("sort");
  return error ? [] : (data as AdminProduct[]);
}
export async function saveProduct(p: Partial<AdminProduct>) {
  const { error } = await sb().rpc("store_admin_save_product", { p });
  if (error) return msg(error);
  try { await fetch("/api/revalidate", { method: "POST" }); } catch { /* 5분 뒤 자동 반영 */ }
  return "";
}

export type AdminSub = { id: string; code: string; product_name: string; cycle: string; qty: number; amount: number; status: string; next_ship: string; cancel_at: string | null; address: { recipient: string; label: string }; created_at: string };
export async function loadAdminSubs() {
  const { data, error } = await sb().from("store_subscriptions").select("id,code,product_name,cycle,qty,amount,status,next_ship,cancel_at,address,created_at").order("created_at", { ascending: false }).limit(200);
  return error ? [] : (data as AdminSub[]);
}
export type AdminOrder = { id: string; code: string; items: { name: string; qty: number }[]; amount: number; status: string; ship_date: string; address: { recipient: string }; created_at: string };
export async function loadAdminOrders() {
  const { data, error } = await sb().from("store_orders").select("id,code,items,amount,status,ship_date,address,created_at").order("created_at", { ascending: false }).limit(200);
  return error ? [] : (data as AdminOrder[]);
}
export type AdminInquiry = { id: string; kind: string; product_id: string | null; category: string; author_name: string; title: string; body: string; is_secret: boolean; answer: string | null; created_at: string };
export async function loadAdminInquiries() {
  const { data, error } = await sb().from("store_inquiries").select("*").order("answered_at", { ascending: true, nullsFirst: true }).order("created_at", { ascending: false }).limit(200);
  return error ? [] : (data as AdminInquiry[]);
}
export async function answerInquiry(id: string, answer: string) {
  const { error } = await sb().rpc("store_admin_answer", { p_id: id, p_answer: answer });
  return error ? msg(error) : "";
}
export type AdminReview = { id: string; product_id: string; author_name: string; rating: number; body: string; hidden: boolean; featured?: boolean; created_at: string };
export async function loadAdminReviews() {
  const q = (cols: string) => sb().from("store_reviews").select(cols).order("created_at", { ascending: false }).limit(200);
  let r = await q("id,product_id,author_name,rating,body,hidden,featured,created_at");
  if (r.error) r = await q("id,product_id,author_name,rating,body,hidden,created_at"); // 8단계 SQL 적용 전
  return r.error ? [] : (r.data as unknown as AdminReview[]);
}
export async function hideReview(id: string, hidden: boolean) {
  const { error } = await sb().rpc("store_admin_hide_review", { p_id: id, p_hidden: hidden });
  if (!error) await refreshPublic();
  return error ? msg(error) : "";
}
/** 홈 '구독자 후기'에 걸기 / 내리기 (최대 6개) */
export async function featureReview(id: string, on: boolean) {
  const { error } = await sb().rpc("store_admin_feature_review", { p_id: id, p_on: on });
  if (!error) await refreshPublic();
  return error ? msg(error) : "";
}
async function refreshPublic() { try { await fetch("/api/revalidate", { method: "POST" }); } catch { /* 5분 뒤 자동 반영 */ } }

// ───────── 기준정보: 지역 · 분류 · 생산자
export type Region = { id: string; name: string; en: string; sort: number };
export type Category = { id: string; name: string; sort: number };
export type Producer = { id: string; name: string; region_id: string; place: string; story: string; since: number | null; image_url?: string | null };
export type Codes = { regions: Region[]; categories: Category[]; producers: Producer[] };
export async function loadCodes(): Promise<Codes> {
  const [r, c, p] = await Promise.all([
    sb().from("store_regions").select("*").order("sort"),
    sb().from("store_categories").select("*").order("sort"),
    sb().from("store_producers").select("*").order("name"),
  ]);
  return { regions: (r.data ?? []) as Region[], categories: (c.data ?? []) as Category[], producers: (p.data ?? []) as Producer[] };
}
async function after(error: { message?: string } | null) {
  if (error) return msg(error);
  try { await fetch("/api/revalidate", { method: "POST" }); } catch { /* 5분 뒤 자동 반영 */ }
  return "";
}
export const saveRegion = async (p: Partial<Region>) => after((await sb().rpc("store_admin_save_region", { p })).error);
export const saveCategory = async (p: Partial<Category>) => after((await sb().rpc("store_admin_save_category", { p })).error);
export const saveProducer = async (p: Partial<Producer>) => after((await sb().rpc("store_admin_save_producer", { p })).error);
export const deleteCode = async (kind: "region" | "category" | "producer", id: string) => after((await sb().rpc("store_admin_delete_code", { p_kind: kind, p_id: id })).error);

// ───────── 사진 올리기: 긴 변 1600px webp로 줄여서 store-images 저장소에
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("변환 실패"))), "image/webp", 0.85));
}
export async function uploadImage(folder: "products" | "producers", key: string, file: File): Promise<{ url?: string; error?: string }> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) return { error: "사진 파일(jpg·png·webp)만 올릴 수 있어요" };
  if (file.size > 20 * 1024 * 1024) return { error: "20MB 이하 사진을 골라 주세요" };
  let blob: Blob;
  try { blob = await shrink(file); } catch { return { error: "이 사진은 열 수 없어요. jpg나 png로 다시 골라 주세요" }; }
  const path = `${folder}/${(key || "new").replace(/[^a-z0-9-]/g, "")}-${Date.now()}.webp`;
  const { error } = await sb().storage.from("store-images").upload(path, blob, { contentType: "image/webp", upsert: false });
  if (error) return { error: error.message.includes("security") || error.message.includes("policy") ? "운영자만 사진을 올릴 수 있어요" : `사진을 올리지 못했어요 (${error.message})` };
  return { url: sb().storage.from("store-images").getPublicUrl(path).data.publicUrl };
}
