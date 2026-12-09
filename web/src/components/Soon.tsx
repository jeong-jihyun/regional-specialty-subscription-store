import Link from "next/link";
import Icon, { IconName } from "./Icon";

export default function Soon({ title, sub, icon, stage, items }: { title: string; sub: string; icon: IconName; stage: string; items: string[] }) {
  return (
    <main className="page">
      <h1 className="title">{title}</h1>
      <p className="sub">{sub}</p>
      <section className="card soon section">
        <span className="soonIcon"><Icon name={icon} size={28} /></span>
        <h2 className="soonTitle">곧 열리는 화면이에요</h2>
        <span className="stageTag">{stage}</span>
        <ul className="soonList">
          {items.map((t) => <li key={t}><Icon name="check" size={16} />{t}</li>)}
        </ul>
        <Link href="/browse" className="btn btnSecondary btnBlock">제철 상품 둘러보기</Link>
      </section>
    </main>
  );
}
