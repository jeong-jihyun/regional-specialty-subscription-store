// 산지한입 카탈로그 타입·계산 함수. 아래 배열은 DB(store_ 테이블) 첫 입력값이자 DB를 못 읽을 때의 예비 데이터.
// 실제 화면은 lib/data.ts getCatalog()로 DB에서 읽는다. (예시 데이터 — 실제 판매 정보가 아님)

export type Cycle = "weekly" | "biweekly" | "monthly";

export const CYCLE_LABEL: Record<Cycle, string> = {
  weekly: "매주 1회",
  biweekly: "격주 1회",
  monthly: "월 1회",
};

export type Region = { id: string; name: string; en: string };
export type Category = { id: string; name: string };
export type Producer = {
  id: string;
  name: string;
  regionId: string;
  place: string;
  story: string;
  since: number;
  image?: string; // 운영자가 올린 사진
};
export type Product = {
  image?: string; // 운영자가 올린 사진
  id: string;
  name: string;
  regionId: string;
  categoryId: string;
  producerId: string;
  emoji: string;
  tone: "green" | "citrus" | "earth" | "sea";
  weight: string;
  price: number; // 1회 상품 금액
  shippingFee: number; // 1회 배송비 (0이면 조건 표기)
  freeShippingNote?: string;
  cycles: Cycle[];
  seasonMonths: number[]; // 제철 월
  summary: string;
  storage: string;
  allergy: string;
  popular?: boolean;
  stock?: number;
};

export type Catalog = { regions: Region[]; categories: Category[]; producers: Producer[]; products: Product[]; source: "db" | "fallback" };

export const REGIONS: Region[] = [
  { id: "jeju", name: "제주", en: "JEJU" },
  { id: "gangwon", name: "강원", en: "GANGWON" },
  { id: "jeonnam", name: "전남", en: "JEONNAM" },
  { id: "gyeongbuk", name: "경북", en: "GYEONGBUK" },
  { id: "chungnam", name: "충남", en: "CHUNGNAM" },
  { id: "gyeongnam", name: "경남", en: "GYEONGNAM" },
];

export const CATEGORIES: Category[] = [
  { id: "fruit", name: "과일" },
  { id: "veg", name: "채소" },
  { id: "grain", name: "쌀·잡곡" },
  { id: "sea", name: "수산" },
  { id: "processed", name: "가공식품" },
];

export const PRODUCERS: Producer[] = [
  { id: "pr-jeju-1", name: "서귀포 감귤농가", regionId: "jeju", place: "제주 서귀포시", since: 2009, story: "바닷바람 맞는 남향 밭에서 한라봉과 감귤을 키웁니다. 완숙 후 수확해 당일 선별합니다." },
  { id: "pr-gw-1", name: "평창 산들농원", regionId: "gangwon", place: "강원 평창군", since: 2014, story: "해발 700m 고랭지에서 감자와 옥수수, 쌈채소를 기릅니다." },
  { id: "pr-jn-1", name: "해남 들녘농부", regionId: "jeonnam", place: "전남 해남군", since: 2011, story: "친환경 인증 논에서 벼를 키우고 주문 직전에 도정합니다." },
  { id: "pr-gb-1", name: "청송 햇살과수원", regionId: "gyeongbuk", place: "경북 청송군", since: 2006, story: "일교차 큰 산자락 과수원에서 사과를 키웁니다." },
  { id: "pr-cn-1", name: "서산 갯마을", regionId: "chungnam", place: "충남 서산시", since: 2017, story: "가로림만 갯벌에서 굴과 감태를 손질해 보냅니다." },
  { id: "pr-gn-1", name: "하동 녹차밭", regionId: "gyeongnam", place: "경남 하동군", since: 2012, story: "지리산 자락 차밭에서 덖음차와 매실청을 만듭니다." },
];

export const PRODUCTS: Product[] = [
  { id: "jeju-hallabong", name: "제주 한라봉 정기박스", regionId: "jeju", categoryId: "fruit", producerId: "pr-jeju-1", emoji: "🍊", tone: "citrus", weight: "3kg 내외 (10~14과)", price: 24900, shippingFee: 0, freeShippingNote: "정기구독 시 무료배송, 1회 구매는 3,000원", cycles: ["biweekly", "monthly"], seasonMonths: [12, 1, 2, 3], summary: "완숙 후 수확한 한라봉을 산지에서 바로 선별", storage: "서늘한 곳 실온 보관, 7일 이내 섭취 권장", allergy: "해당 없음", popular: true },
  { id: "jeju-gamgyul", name: "제주 노지 감귤 박스", regionId: "jeju", categoryId: "fruit", producerId: "pr-jeju-1", emoji: "🍊", tone: "citrus", weight: "5kg (S~M 혼합)", price: 19900, shippingFee: 3000, cycles: ["weekly", "biweekly"], seasonMonths: [11, 12, 1], summary: "새콤달콤한 겨울 노지 감귤", storage: "서늘한 곳 실온 보관", allergy: "해당 없음" },
  { id: "gw-potato-corn", name: "강원 감자·옥수수 박스", regionId: "gangwon", categoryId: "veg", producerId: "pr-gw-1", emoji: "🥔", tone: "earth", weight: "4kg 내외", price: 18900, shippingFee: 3000, cycles: ["biweekly", "monthly"], seasonMonths: [6, 7, 8, 9], summary: "고랭지 수미감자와 찰옥수수 구성", storage: "감자는 빛을 피해 서늘한 곳, 옥수수는 냉장", allergy: "해당 없음", popular: true },
  { id: "gw-greens", name: "평창 고랭지 쌈채소", regionId: "gangwon", categoryId: "veg", producerId: "pr-gw-1", emoji: "🥬", tone: "green", weight: "1.2kg (5~6종)", price: 15900, shippingFee: 3000, cycles: ["weekly", "biweekly"], seasonMonths: [5, 6, 7, 8, 9, 10], summary: "매주 바뀌는 제철 쌈채소 모둠", storage: "냉장 보관, 3일 이내 섭취 권장", allergy: "해당 없음" },
  { id: "jn-rice", name: "해남 유기농 쌀 구독", regionId: "jeonnam", categoryId: "grain", producerId: "pr-jn-1", emoji: "🌾", tone: "earth", weight: "5kg (당일 도정)", price: 32000, shippingFee: 0, freeShippingNote: "무료배송 (조건 없음)", cycles: ["monthly"], seasonMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], summary: "주문 직전 도정한 친환경 햅쌀", storage: "밀봉 후 서늘한 곳, 개봉 후 1개월 이내", allergy: "해당 없음", popular: true },
  { id: "jn-grain-mix", name: "해남 오색 잡곡", regionId: "jeonnam", categoryId: "grain", producerId: "pr-jn-1", emoji: "🫘", tone: "earth", weight: "2kg (5종 혼합)", price: 21000, shippingFee: 3000, cycles: ["monthly"], seasonMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], summary: "현미·찰보리·서리태 등 5가지 잡곡", storage: "밀봉 후 서늘한 곳", allergy: "대두 포함" },
  { id: "gb-apple", name: "경북 청송 사과 산지박스", regionId: "gyeongbuk", categoryId: "fruit", producerId: "pr-gb-1", emoji: "🍎", tone: "citrus", weight: "3kg 가정용 혼합", price: 29000, shippingFee: 0, freeShippingNote: "정기구독 시 무료배송, 1회 구매는 3,000원", cycles: ["biweekly", "monthly"], seasonMonths: [9, 10, 11, 12, 1], summary: "일교차가 만든 아삭한 부사", storage: "비닐째 냉장 보관", allergy: "해당 없음", popular: true },
  { id: "gb-apple-juice", name: "청송 사과즙 30포", regionId: "gyeongbuk", categoryId: "processed", producerId: "pr-gb-1", emoji: "🧃", tone: "green", weight: "100ml × 30포", price: 26000, shippingFee: 3000, cycles: ["monthly"], seasonMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], summary: "사과 100% 착즙, 무가당", storage: "실온 보관, 개봉 후 즉시 섭취", allergy: "해당 없음" },
  { id: "cn-oyster", name: "서산 가로림만 굴", regionId: "chungnam", categoryId: "sea", producerId: "pr-cn-1", emoji: "🦪", tone: "sea", weight: "1kg (깐굴)", price: 23000, shippingFee: 4000, cycles: ["weekly", "biweekly"], seasonMonths: [11, 12, 1, 2], summary: "갯벌 자연산 굴을 당일 손질해 냉장 발송", storage: "0~5℃ 냉장, 수령 당일 섭취 권장", allergy: "굴(조개류) 포함" },
  { id: "cn-gamtae", name: "서산 감태 선물세트", regionId: "chungnam", categoryId: "sea", producerId: "pr-cn-1", emoji: "🌿", tone: "sea", weight: "20매 × 2봉", price: 17000, shippingFee: 3000, cycles: ["monthly"], seasonMonths: [12, 1, 2, 3], summary: "겨울 갯벌에서 채취한 감태를 구워 말림", storage: "직사광선 피해 실온, 개봉 후 냉동", allergy: "해당 없음" },
  { id: "gn-tea", name: "하동 덖음 녹차", regionId: "gyeongnam", categoryId: "processed", producerId: "pr-gn-1", emoji: "🍵", tone: "green", weight: "80g (세작)", price: 22000, shippingFee: 3000, cycles: ["monthly"], seasonMonths: [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3], summary: "손으로 아홉 번 덖은 세작 녹차", storage: "밀봉 후 냉장 보관", allergy: "해당 없음" },
  { id: "gn-maesil", name: "하동 매실청", regionId: "gyeongnam", categoryId: "processed", producerId: "pr-gn-1", emoji: "🫙", tone: "green", weight: "1L", price: 18000, shippingFee: 3000, cycles: ["monthly"], seasonMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], summary: "1년 숙성한 청매실 원액", storage: "개봉 후 냉장 보관", allergy: "해당 없음" },
];

export const regionOf = (c: Catalog, id: string) => c.regions.find((r) => r.id === id) ?? { id, name: id, en: id.toUpperCase() };
export const categoryOf = (c: Catalog, id: string) => c.categories.find((x) => x.id === id) ?? { id, name: id };
export const producerOf = (c: Catalog, id: string) => c.producers.find((p) => p.id === id) ?? { id, name: "", regionId: "", place: "", story: "", since: 0 };
export const productOf = (c: Catalog, id: string) => c.products.find((p) => p.id === id);

export const won = (n: number) => n.toLocaleString("ko-KR") + "원";

export function inSeason(p: Product, month: number) {
  return p.seasonMonths.includes(month);
}

export type Filter = {
  regionId?: string;
  categoryId?: string;
  maxPrice?: number;
  seasonOnly?: boolean;
  q?: string;
  sort?: "popular" | "priceAsc" | "priceDesc";
};

export function filterProducts(c: Catalog, f: Filter, month: number) {
  const list = c.products;
  const q = (f.q ?? "").trim().toLowerCase();
  const out = list.filter((p) => {
    if (f.regionId && p.regionId !== f.regionId) return false;
    if (f.categoryId && p.categoryId !== f.categoryId) return false;
    if (f.maxPrice && p.price > f.maxPrice) return false;
    if (f.seasonOnly && !inSeason(p, month)) return false;
    if (q) {
      const hay = [p.name, regionOf(c, p.regionId).name, categoryOf(c, p.categoryId).name, producerOf(c, p.producerId).name].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  if (f.sort === "priceAsc") out.sort((a, b) => a.price - b.price);
  else if (f.sort === "priceDesc") out.sort((a, b) => b.price - a.price);
  else out.sort((a, b) => Number(!!b.popular) - Number(!!a.popular));
  return out;
}
