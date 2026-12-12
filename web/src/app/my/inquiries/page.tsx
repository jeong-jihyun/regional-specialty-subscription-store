"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useUser } from "@/lib/useUser";
import { type Inquiry, loadMyInquiries } from "@/lib/community";
import { AskForm } from "@/app/products/[id]/Community";
import Icon from "@/components/Icon";

const day = (s: string) => s.slice(0, 10).replace(/-/g, ".");

export default function Page() {
  const user = useUser();
  const [list, setList] = useState<Inquiry[] | null>(null);
  const [err, setErr] = useState("");
  const [writing, setWriting] = useState(false);
  const reload = useCallback(async () => { const r = await loadMyInquiries(); setList(r.list); setErr(r.error); }, []);
  useEffect(() => { if (user) reload(); }, [user, reload]);

  if (user === undefined) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 200 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page"><h1 className="title">문의</h1>
      <section className="card soon section"><h2 className="soonTitle">로그인하면 문의할 수 있어요</h2>
        <Link href="/login?next=/my/inquiries" className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인</Link></section></main>
  );
  return (
    <main id="main" tabIndex={-1} className="page">
      <Link href="/my" className="btn btnGhost backLink"><Icon name="back" size={18} />마이</Link>
      <div className="rowBetween"><h1 className="title">문의</h1>{!writing && <button className="btn btnPrimary" onClick={() => setWriting(true)}>1:1 문의하기</button>}</div>
      <p className="sub">배송·결제·구독 문의는 1:1로, 상품 문의는 상품 화면에서 남길 수 있어요. 둘 다 여기서 답변을 확인해요.</p>
      {writing && <AskForm onDone={() => { setWriting(false); reload(); }} onCancel={() => setWriting(false)} />}
      {err && <p className="errText" role="alert">{err}</p>}
      <section className="section">
        {list === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 120 }} /> : list.length === 0 ? (
          <div className="card empty"><b>남긴 문의가 없어요</b>궁금한 점이 있으면 1:1 문의를 남겨 주세요.</div>
        ) : (
          <ul className="postList">{list.map((q) => (
            <li key={q.id} className="card post">
              <div className="rowBetween">
                <span>{q.answer ? <span className="pill pillGreen">답변 완료</span> : <span className="pill">답변 대기</span>} <span className="pill">{q.kind === "product" ? "상품" : q.category}</span></span>
                <span className="caption num">{day(q.created_at)}</span>
              </div>
              <b style={{ display: "block", marginTop: 6 }}>{q.title}</b>
              <p className="postBody">{q.body}</p>
              {q.kind === "product" && q.product_id && <Link href={`/products/${q.product_id}`} className="caption">상품 보기</Link>}
              {q.answer && <div className="answerBox"><b>판매자 답변</b><p>{q.answer}</p></div>}
            </li>
          ))}</ul>
        )}
      </section>
    </main>
  );
}
