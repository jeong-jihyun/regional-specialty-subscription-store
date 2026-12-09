// 한국 시간 기준 오늘/이번 달
export function kstNow(d = new Date()) {
  return new Date(d.getTime() + 9 * 3600 * 1000);
}
export function kstMonth(d = new Date()) {
  return kstNow(d).getUTCMonth() + 1;
}
