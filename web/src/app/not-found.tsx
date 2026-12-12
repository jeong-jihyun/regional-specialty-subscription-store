import Link from "next/link";
export default function NotFound() {
  return (<main id="main" tabIndex={-1} className="page"><div className="card empty section"><b>찾는 화면이 없어요</b>주소가 바뀌었거나 판매가 끝난 상품일 수 있어요.<div style={{ marginTop: 16 }}><Link href="/browse" className="btn btnPrimary">상품 둘러보기</Link></div></div></main>);
}
