import Link from "next/link";
import { notFound } from "next/navigation";
import { PRODUCTS, categoryOf, producerOf, productOf, regionOf, won, inSeason } from "@/lib/catalog";
import { getCatalog } from "@/lib/data";
import { kstMonth } from "@/lib/time";
import Icon from "@/components/Icon";
import Photo, { photoOf } from "@/components/Photo";
import CyclePicker from "./CyclePicker";
import Community from "./Community";
import { storyText } from "@/lib/richtext";
import ProductCard from "@/components/ProductCard";

export const revalidate = 300;
export const dynamicParams = true;
export function generateStaticParams() { return PRODUCTS.map((p) => ({ id: p.id })); }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const p = productOf(await getCatalog(), (await params).id);
  return { title: p ? `${p.name} | 산지한입` : "상품 없음 | 산지한입" };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const c = await getCatalog();
  const p = productOf(c, (await params).id);
  if (!p) notFound();
  const month = kstMonth();
  const r = regionOf(c, p.regionId);
  const pr = producerOf(c, p.producerId);
  const season = p.seasonMonths.length === 12 ? "연중" : p.seasonMonths.map((m) => `${m}월`).join("·");
  const more = c.products.filter((x) => x.producerId === p.producerId && x.id !== p.id).slice(0, 2);

  return (
    <main id="main" tabIndex={-1} className="page detail">
      <Link href="/browse" className="btn btnGhost backLink"><Icon name="back" size={18} />목록</Link>
      <div className="detailGrid">
        <div className={`detailPhoto tone-${p.tone}`}>
          <Photo k={p.id} src={p.image} emoji={p.emoji} alt={`${p.name} — ${p.weight}`} className="cover" sizes="(min-width:1024px) 50vw, 100vw" showNote priority />
          {inSeason(p, month) && p.seasonMonths.length < 12 && <span className="pBadge">지금 제철</span>}
        </div>

        <div>
          <span className="pTag">{r.en} · {categoryOf(c, p.categoryId).name}</span>
          <h1 className="title" style={{ marginTop: 4 }}>{p.name}</h1>
          <p className="sub">{pr.place} · {pr.name}</p>

          <section className="card infoList section" aria-label="구성과 배송 조건">
            <div><span>구성</span><b>{p.weight}</b></div>
            <div><span>제철</span><b>{season}</b></div>
            <div><span>배송 주기</span><b>{p.cycles.map((c) => ({ weekly: "매주", biweekly: "격주", monthly: "월 1회" })[c]).join(" · ")}</b></div>
            <div><span>배송비</span><b>{p.shippingFee ? `${won(p.shippingFee)} / 회` : p.freeShippingNote}</b></div>
            <div><span>변경 마감</span><b>출고 3일 전까지 (예시 정책)</b></div>
          </section>

          <CyclePicker p={p} />
        </div>
      </div>

      <section className="section">
        <div className="sectionHead"><h2>상품 정보</h2></div>
        <div className="card infoList">
          <div><span>소개</span><b>{p.summary}</b></div>
          <div><span>보관</span><b>{p.storage}</b></div>
          <div><span>알레르기</span><b>{p.allergy}</b></div>
          <div><span>원산지</span><b>{pr.place}</b></div>
        </div>
      </section>

      <section className="section">
        <div className="sectionHead"><h2>생산자</h2></div>
        <Link href={`/producers/${pr.id}`} className="card story detailStory storyLink" aria-label={`${pr.name} 이야기 보기`}>
          {(pr.image || photoOf(pr.id)) && <div className="storyPhoto"><Photo k={pr.id} src={pr.image} emoji="" alt={`${pr.place} 산지 풍경`} className="cover" sizes="(min-width:1024px) 50vw, 100vw" /></div>}
          <div>
          <span className="storyBadge">✓ 산지 확인 · {r.name}</span>
          <h3 style={{ fontSize: 16, marginTop: 10 }}>{pr.name}</h3>
          <p className="caption" style={{ marginTop: 6 }}>{storyText(pr.story, 110)}</p>
          <p className="caption" style={{ marginTop: 6 }}>{pr.since}년부터 · {pr.place}</p>
          <span className="moreLink">이야기 더 보기 ›</span>
          </div>
        </Link>
      </section>

      <Community productId={p.id} />

      {more.length > 0 && (
        <section className="section">
          <div className="sectionHead"><h2>같은 생산자의 상품</h2></div>
          <div className="grid">{more.map((x) => <ProductCard key={x.id} p={x} month={month} region={r} />)}</div>
        </section>
      )}
      <p className="notice">※ 예시 상품입니다. 실제 구성·중량은 수확 상황에 따라 달라질 수 있으며 결제가 이뤄지지 않습니다.</p>
    </main>
  );
}
