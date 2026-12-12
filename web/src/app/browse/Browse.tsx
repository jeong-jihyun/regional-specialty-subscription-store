"use client";
import { useEffect, useMemo, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import ProductCard from "@/components/ProductCard";
import Icon from "@/components/Icon";
import { Catalog, filterProducts, Filter, regionOf } from "@/lib/catalog";

const PRICES = [
  { v: "", label: "가격 전체" },
  { v: "20000", label: "2만원 이하" },
  { v: "25000", label: "2만5천원 이하" },
  { v: "30000", label: "3만원 이하" },
];

export default function Browse({ month, catalog }: { month: number; catalog: Catalog }) {
  const { regions: REGIONS, categories: CATEGORIES } = catalog;
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const searchRef = useRef<HTMLInputElement>(null);

  const f: Filter = {
    regionId: sp.get("region") ?? undefined,
    categoryId: sp.get("cat") ?? undefined,
    maxPrice: sp.get("max") ? Number(sp.get("max")) : undefined,
    seasonOnly: sp.get("season") === "1",
    q: sp.get("q") ?? "",
    sort: (sp.get("sort") as Filter["sort"]) ?? "popular",
  };
  const list = useMemo(() => filterProducts(catalog, f, month), [sp, month, catalog]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (sp.get("focus") === "1") searchRef.current?.focus(); }, [sp]);

  function set(key: string, value?: string) {
    const next = new URLSearchParams(sp.toString());
    next.delete("focus");
    if (value) next.set(key, value); else next.delete(key);
    router.replace(`${path}${next.toString() ? "?" + next : ""}`, { scroll: false });
  }
  const active = [f.regionId, f.categoryId, f.maxPrice, f.seasonOnly, f.q].some(Boolean);

  return (
    <main id="main" tabIndex={-1} className="page">
      <h1 className="title">산지 둘러보기</h1>
      <p className="sub">지역과 제철 품목으로 나에게 맞는 박스를 찾아보세요.</p>

      <div className="search" style={{ marginTop: 16 }}>
        <Icon name="search" size={18} />
        <input ref={searchRef} type="search" aria-label="상품 검색" placeholder="상품명, 지역, 생산자 검색" defaultValue={f.q} onChange={(e) => set("q", e.target.value)} />
      </div>

      <div className="chips" style={{ marginTop: 12 }} role="group" aria-label="지역 필터">
        <button className="chip" aria-pressed={!f.regionId} onClick={() => set("region")}>전체 지역</button>
        {REGIONS.map((r) => (
          <button key={r.id} className="chip" aria-pressed={f.regionId === r.id} onClick={() => set("region", f.regionId === r.id ? undefined : r.id)}>{r.name}</button>
        ))}
      </div>
      <div className="chips" role="group" aria-label="품목 필터">
        <button className="chip" aria-pressed={!f.categoryId} onClick={() => set("cat")}>전체 품목</button>
        {CATEGORIES.map((c) => (
          <button key={c.id} className="chip" aria-pressed={f.categoryId === c.id} onClick={() => set("cat", f.categoryId === c.id ? undefined : c.id)}>{c.name}</button>
        ))}
      </div>

      <div className="selectRow" style={{ marginTop: 6 }}>
        <select className="select" aria-label="가격" value={f.maxPrice ?? ""} onChange={(e) => set("max", e.target.value)}>
          {PRICES.map((p) => <option key={p.v} value={p.v}>{p.label}</option>)}
        </select>
        <select className="select" aria-label="정렬" value={f.sort} onChange={(e) => set("sort", e.target.value === "popular" ? undefined : e.target.value)}>
          <option value="popular">인기순</option>
          <option value="priceAsc">낮은 가격순</option>
          <option value="priceDesc">높은 가격순</option>
        </select>
        <label className="toggle"><input type="checkbox" checked={f.seasonOnly} onChange={(e) => set("season", e.target.checked ? "1" : undefined)} />{month}월 제철만</label>
      </div>

      <div className="sectionHead" style={{ marginTop: 20 }}>
        <h2 aria-live="polite">상품 {list.length}개</h2>
        {active && <button className="btn btnGhost" style={{ minHeight: 36, padding: 0 }} onClick={() => router.replace(path)}>필터 초기화</button>}
      </div>

      {list.length ? (
        <div className="grid">{list.map((p) => <ProductCard key={p.id} p={p} month={month} region={regionOf(catalog, p.regionId)} />)}</div>
      ) : (
        <div className="card empty"><b>조건에 맞는 상품이 없어요</b>필터를 줄이거나 다른 지역을 골라 보세요.</div>
      )}
    </main>
  );
}
