import "server-only";
import { createClient } from "@supabase/supabase-js";
import { CATEGORIES, PRODUCERS, PRODUCTS, REGIONS, type Catalog, type Cycle, type Product } from "./catalog";

// 카탈로그는 공개 데이터라 로그인 없이 읽음. 5분마다 새로 읽음.
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { persistSession: false },
  global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 300 } }) },
});

type Row = Record<string, unknown>;
const toProduct = (r: Row): Product => ({
  id: r.id as string, name: r.name as string, regionId: r.region_id as string, categoryId: r.category_id as string,
  producerId: r.producer_id as string, emoji: r.emoji as string, tone: r.tone as Product["tone"], weight: r.weight as string,
  price: r.price as number, shippingFee: r.shipping_fee as number, freeShippingNote: (r.free_shipping_note as string) ?? undefined,
  cycles: r.cycles as Cycle[], seasonMonths: r.season_months as number[], summary: r.summary as string,
  storage: r.storage as string, allergy: r.allergy as string, popular: r.popular as boolean, stock: r.stock as number,
  image: (r.image_url as string) || undefined,
});

export async function getCatalog(): Promise<Catalog> {
  try {
    const [rg, ct, pr, pd] = await Promise.all([
      sb.from("store_regions").select("*").order("sort"),
      sb.from("store_categories").select("*").order("sort"),
      sb.from("store_producers").select("*"),
      sb.from("store_products").select("*").order("sort"),
    ]);
    const err = rg.error || ct.error || pr.error || pd.error;
    if (err) throw err;
    return {
      regions: rg.data!.map((r) => ({ id: r.id, name: r.name, en: r.en })),
      categories: ct.data!.map((c) => ({ id: c.id, name: c.name })),
      producers: pr.data!.map((p) => ({ id: p.id, name: p.name, regionId: p.region_id, place: p.place, story: p.story, since: p.since, image: p.image_url || undefined })),
      products: pd.data!.map(toProduct),
      source: "db",
    };
  } catch (e) {
    console.error("카탈로그 DB 읽기 실패, 예비 데이터 사용", e);
    return { regions: REGIONS, categories: CATEGORIES, producers: PRODUCERS, products: PRODUCTS, source: "fallback" };
  }
}
