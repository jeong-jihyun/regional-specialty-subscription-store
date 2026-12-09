/** 숫자만 받아 010-1234-5678 꼴로 */
export function formatPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
}
export const isPhone = (v: string) => /^01[016789]-?\d{3,4}-?\d{4}$/.test(v);
