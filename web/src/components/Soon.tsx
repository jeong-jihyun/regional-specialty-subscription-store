import Link from "next/link";
export default function Soon({ title, sub, emoji, stage }: { title: string; sub: string; emoji: string; stage: string }) {
  return (
    <main className="page">
      <h1 className="title">{title}</h1>
      <p className="sub">{sub}</p>
      <div className="card soon section">
        <div className="em" aria-hidden>{emoji}</div>
        <p style={{ marginTop: 8 }}>이 화면은 다음 단계에서 열립니다.</p>
        <span className="stageTag">{stage}</span>
        <div style={{ marginTop: 16 }}><Link href="/browse" className="btn btnSecondary">상품 둘러보기</Link></div>
      </div>
    </main>
  );
}
