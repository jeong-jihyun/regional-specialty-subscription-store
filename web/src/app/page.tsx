import Link from "next/link";
import { storyText } from "@/lib/richtext";
import ProductCard from "@/components/ProductCard";
import Photo, { photoOf } from "@/components/Photo";
import { producerOf, inSeason, regionOf, won, productOf, CYCLE_LABEL } from "@/lib/catalog";
import { getCatalog } from "@/lib/data";
import { kstMonth } from "@/lib/time";

export const revalidate = 300;

const REVIEWS = [
  { who: "김*연", product: "jeju-hallabong", stars: 5, text: "박스 열자마자 향이 확 올라와요. 크기도 고르고 상한 것 없이 왔어요." },
  { who: "박*호", product: "jn-rice", stars: 5, text: "도정일이 박스에 적혀 있어서 믿음이 갑니다. 매달 알아서 오니 편해요." },
  { who: "이*진", product: "gb-apple", stars: 4, text: "가정용이라 모양은 제각각이지만 맛은 최고. 다음 회차는 격주로 바꿨어요." },
];

export default async function Home() {
  const c = await getCatalog();
  const { products: PRODUCTS, producers: PRODUCERS, regions: REGIONS } = c;
  const month = kstMonth();
  const seasonal = PRODUCTS.filter((p) => inSeason(p, month) && p.seasonMonths.length < 12).slice(0, 4);
  const popular = PRODUCTS.filter((p) => p.popular).slice(0, 4);
  const pick = seasonal[0] ?? popular[0];
  return (
    <main className="page">
      <section className={`hero${photoOf("hero") ? " heroPhoto" : ""}`} aria-labelledby="hero-title">
        {photoOf("hero") && <div className="heroBg"><Photo k="hero" emoji="" alt="" className="cover" sizes="(min-width:1024px) 1040px, 100vw" priority /></div>}
        <p className="heroKicker">{month}월 · LOCAL PICK</p>
        <h1 id="hero-title" className="heroTitle">이번 달 산지에서<br />가장 맛있는 것</h1>
        <p className="heroText">{pick.name}, {producerOf(c, pick.producerId).place}에서 바로 보내드려요.</p>
        <div className="heroCta"><Link href={`/products/${pick.id}`} className="btn btnPrimary">이번 달 박스 보기</Link></div>
        {!photoOf("hero") && <span className="heroEmoji" aria-hidden>{pick.emoji}</span>}
      </section>

      <section className="section" aria-labelledby="regions-title">
        <div className="sectionHead"><h2 id="regions-title">어느 지역을 만나볼까요?</h2><span>지역별 큐레이션</span></div>
        <div className="chips">
          <Link href="/browse" className="chip" aria-pressed="true" role="button">전체</Link>
          {REGIONS.map((r) => (
            <Link key={r.id} href={`/browse?region=${r.id}`} className="chip" role="button" aria-pressed="false">{r.name}</Link>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="box-title">
        <div className="sectionHead"><h2 id="box-title">{month}월 제철 박스</h2><Link href="/browse?season=1">전체 보기 ›</Link></div>
        <div className="grid">
          {seasonal.map((p) => <ProductCard key={p.id} p={p} month={month} region={regionOf(c, p.regionId)} />)}
        </div>
      </section>

      <div className="homeSplit">
        <section className="section" aria-labelledby="pop-title">
          <div className="sectionHead"><h2 id="pop-title">인기 구독</h2><span>구독자가 많이 고른</span></div>
          <div style={{ display: "grid", gap: 10 }}>
            {popular.map((p) => (
              <Link key={p.id} href={`/products/${p.id}`} className="card boxRow">
                <span className={`boxEmoji tone-${p.tone}`} aria-hidden><Photo k={p.id} src={p.image} emoji={p.emoji} alt="" className="cover" sizes="56px" /></span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: "block" }}>{p.name}</b>
                  <span className="caption">{p.cycles.map((c) => CYCLE_LABEL[c]).join(" · ")} · {p.weight}</span>
                </span>
                <b className="num">{won(p.price)}</b>
              </Link>
            ))}
          </div>
        </section>

        <section className="section" aria-labelledby="story-title">
          <div className="sectionHead"><h2 id="story-title">생산자 이야기</h2><span>산지에서 온 편지</span></div>
          <div className="hscroll">
            {PRODUCERS.slice(0, 3).map((pr) => (
              <Link key={pr.id} href={`/producers/${pr.id}`} className="card story storyLink">
                {(pr.image || photoOf(pr.id)) && <div className="storyPhoto"><Photo k={pr.id} src={pr.image} emoji="" alt={`${pr.place} 산지 풍경`} className="cover" sizes="(min-width:1024px) 33vw, 80vw" /></div>}
                <span className="storyBadge">✓ 산지 확인 · {pr.place}</span>
                <h3 style={{ fontSize: 16, marginTop: 10 }}>{pr.name}</h3>
                <p className="caption" style={{ marginTop: 6 }}>{storyText(pr.story)}</p>
                <p className="caption" style={{ marginTop: 8 }}>{pr.since}년부터 농사 · <span className="moreLink">이야기 보기 ›</span></p>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <section className="section" aria-labelledby="review-title">
        <div className="sectionHead"><h2 id="review-title">구독자 후기</h2><span>예시 후기</span></div>
        <div className="hscroll">
          {REVIEWS.map((r) => (
            <article key={r.who} className="card review">
              <span className="stars" aria-label={`별점 ${r.stars}점`}>{"★".repeat(r.stars)}{"☆".repeat(5 - r.stars)}</span>
              <p style={{ marginTop: 6 }}>{r.text}</p>
              <p className="caption" style={{ marginTop: 8 }}>{r.who} · {productOf(c, r.product)?.name}</p>
            </article>
          ))}
        </div>
      </section>

      <p className="notice">※ 상품·가격·생산자·후기는 화면 확인용 예시 데이터입니다. 실제 판매·결제가 이뤄지지 않습니다.</p>
    </main>
  );
}
