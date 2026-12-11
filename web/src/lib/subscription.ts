// 정기배송 규칙 (subscribe/core.py를 옮김). 날짜는 한국 시간 기준 "YYYY-MM-DD" 문자열로 다룬다.
import type { Cycle } from "./catalog";

export const CUTOFF_DAYS = 3; // 출고 3일 전까지 변경·건너뛰기
export const CHARGE_BEFORE = 2; // 출고 2일 전 결제
export const RETRY_AFTER = [1, 3]; // 결제 실패 후 1일, 3일 뒤 재시도 → 그래도 실패하면 일시정지
export const FIRST_SHIP_MIN = 4; // 첫 배송일은 오늘+4일부터
export const FIRST_SHIP_MAX = 60;
export const NO_SHIP_DOW = [0, 1]; // 일·월요일 출고 없음
export const MAX_QTY = 5;

export type PayMethod = "card" | "kakaopay" | "tosspay";
export const PAY_LABEL: Record<PayMethod, string> = { card: "신용·체크카드", kakaopay: "카카오페이", tosspay: "토스페이" };

const pad = (n: number) => String(n).padStart(2, "0");
const toUTC = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** 한국 시간 오늘 */
export function kstToday(now = new Date()) { return fmt(new Date(now.getTime() + 9 * 3600_000)); }
export function addDays(s: string, n: number) { const d = toUTC(s); d.setUTCDate(d.getUTCDate() + n); return fmt(d); }
export function dow(s: string) { return toUTC(s).getUTCDay(); }
export function daysBetween(a: string, b: string) { return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86400_000); }

/** 월 구독: 시작일과 같은 날, 없으면 그 달 말일 (31일 → 2월 28/29일) */
function addMonth(s: string, anchorDay: number) {
  const d = toUTC(s); const y = d.getUTCFullYear() + (d.getUTCMonth() === 11 ? 1 : 0); const m = (d.getUTCMonth() + 1) % 12;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return fmt(new Date(Date.UTC(y, m, Math.min(anchorDay, last))));
}

export function shipDates(start: string, cycle: Cycle, count: number, anchor?: number) {
  const out: string[] = []; let d = start; const day = anchor ?? toUTC(start).getUTCDate();
  for (let i = 0; i < count; i++) { out.push(d); d = cycle === "monthly" ? addMonth(d, day) : addDays(d, cycle === "weekly" ? 7 : 14); }
  return out;
}
export const chargeDate = (ship: string) => addDays(ship, -CHARGE_BEFORE);
export const changeDeadline = (ship: string) => addDays(ship, -CUTOFF_DAYS);
export const canChange = (ship: string, today: string) => daysBetween(today, ship) >= CUTOFF_DAYS;

/** 고를 수 있는 첫 배송일 (서버 함수와 같은 규칙) */
export function isValidFirstShip(s: string, today: string) {
  const n = daysBetween(today, s);
  return n >= FIRST_SHIP_MIN && n <= FIRST_SHIP_MAX && !NO_SHIP_DOW.includes(dow(s));
}
export function firstShipOptions(today: string) {
  const out: string[] = [];
  for (let n = FIRST_SHIP_MIN; n <= FIRST_SHIP_MAX; n++) { const d = addDays(today, n); if (!NO_SHIP_DOW.includes(dow(d))) out.push(d); }
  return out;
}

/** 결제가 실패했을 때의 일정: 재시도 날짜들 + 일시정지되는 날 */
export function retryPlan(charge: string) {
  let last = charge; const retries: string[] = [];
  for (const n of RETRY_AFTER) { last = addDays(last, n); retries.push(last); }
  return { retries, pauseOn: last };
}

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
/** 12월 15일 (화) */
export function kDate(s: string, withDow = true) {
  const d = toUTC(s); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일${withDow ? ` (${DOW[d.getUTCDay()]})` : ""}`;
}

export const PAUSE_WEEKS = [2, 4, 8] as const;
export const CANCEL_REASONS = ["양이 많아서 남아요", "가격이 부담돼요", "품질·신선도가 아쉬워요", "배송 일정이 맞지 않아요", "다른 곳에서 사요", "기타"];

export type Sub = {
  id: string; code: string; product_id: string; product_name: string; cycle: Cycle; qty: number; unit_price: number; shipping_fee: number; amount: number;
  first_ship: string; next_ship: string; next_charge: string; anchor_day: number | null; pay_method: PayMethod; pay_test_fail: boolean; pay_failed_for?: string | null; paid_for?: string | null;
  status: "active" | "paused" | "canceled"; paused_until: string | null; cancel_at: string | null; canceled_at: string | null;
  pending_cycle: Cycle | null; pending_qty: number | null; pending_from: string | null;
  address: { label: string; recipient: string; phone?: string; zip?: string; addr1?: string; addr2?: string };
  next_address?: { label: string; recipient: string; addr1?: string } | null; next_address_for?: string | null;
};
/** 그 출고일에 쓰일 배송지 (이번 회차만 바꾼 경우 반영) */
export const addressFor = (s: Sub, ship: string) => (s.next_address && s.next_address_for === ship ? s.next_address : s.address);
/** 화면에 보일 상태 한 줄 */
export function statusOf(s: Sub) {
  if (s.status === "canceled") return { label: "해지", tone: "" };
  if (s.cancel_at) return { label: "해지 예정", tone: "pillWarn" };
  if (s.status === "paused") return { label: "일시정지", tone: "pillWarn" };
  return { label: "구독 중", tone: "pillGreen" };
}
