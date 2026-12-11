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

export type HomeReview = { id: string; product_id: string; author_name: string; rating: number; body: string };
/** 홈 '구독자 후기': 운영자가 홈에 건 후기(최대 6개). 없으면 별점 4 이상 최근 후기 3개. */
export async function getHomeReviews(): Promise<{ list: HomeReview[]; picked: boolean }> {
  const cols = "id,product_id,author_name,rating,body";
  try {
    const f = await sb.from("store_reviews").select(cols).eq("featured", true).eq("hidden", false).order("created_at", { ascending: false }).limit(6);
    if (!f.error && f.data.length) return { list: f.data as HomeReview[], picked: true };
    const r = await sb.from("store_reviews").select(cols).eq("hidden", false).gte("rating", 4).order("created_at", { ascending: false }).limit(3);
    return { list: r.error ? [] : (r.data as HomeReview[]), picked: false };
  } catch {
    return { list: [], picked: false };
  }
}
