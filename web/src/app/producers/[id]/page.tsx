import Link from "next/link";
import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/data";
import { kstMonth } from "@/lib/time";
import { regionOf } from "@/lib/catalog";
import { storyHtml, storyText } from "@/lib/richtext";
import Photo, { photoOf } from "@/components/Photo";
import ProductCard from "@/components/ProductCard";
import Icon from "@/components/Icon";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getCatalog();
  const pr = c.producers.find((x) => x.id === id);
  return pr ? { title: `${pr.name} | 산지한입 생산자`, description: storyText(pr.story, 120) } : { title: "생산자 | 산지한입" };
}

export default async function ProducerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getCatalog();
  const pr = c.producers.find((x) => x.id === id);
  if (!pr) notFound();
  const r = regionOf(c, pr.regionId);
  const month = kstMonth();
  const items = c.products.filter((p) => p.producerId === pr.id);
  const hasPhoto = !!(pr.image || photoOf(pr.id));
  return (
    <main id="main" tabIndex={-1} className="page">
      <Link href="/browse" className="btn btnGhost backLink"><Icon name="back" size={18} />둘러보기</Link>
      <article className="producerPage">
        {hasPhoto && <div className="producerHero"><Photo k={pr.id} src={pr.image} emoji="" alt={`${pr.place} 산지 풍경`} className="cover" sizes="(min-width:1024px) 1040px, 100vw" priority /></div>}
        <div className="section">
          <span className="storyBadge">✓ 산지 확인 · {r.name}</span>
          <h1 className="title" style={{ marginTop: 10 }}>{pr.name}</h1>
          <p className="caption">{[pr.since ? `${pr.since}년부터` : "", pr.place].filter(Boolean).join(" · ")}</p>
          <div className="richText producerStory section" dangerouslySetInnerHTML={{ __html: storyHtml(pr.story) || "<p>소개를 준비하고 있어요.</p>" }} />
        </div>
      </article>
      {items.length > 0 && (
        <section className="section">
          <div className="sectionHead"><h2>{pr.name}의 상품</h2><span>{items.length}개</span></div>
          <div className="grid">{items.map((p) => <ProductCard key={p.id} p={p} month={month} region={r} />)}</div>
        </section>
      )}
    </main>
  );
}
