import { getCatalog } from "./data";
import type { ProductLite } from "./shop";

/** 클라이언트 화면에 넘길 가벼운 상품 목록 (서버에서 사용) */
export async function productsLite(): Promise<Record<string, ProductLite>> {
  const c = await getCatalog();
  const out: Record<string, ProductLite> = {};
  for (const p of c.products) out[p.id] = { id: p.id, name: p.name, weight: p.weight, price: p.price, shippingFee: p.shippingFee, emoji: p.emoji, tone: p.tone, cycles: p.cycles, image: p.image };
  return out;
}
