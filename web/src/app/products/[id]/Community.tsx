"use client";
import { tabKeys } from "@/lib/a11y";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useUser } from "@/lib/useUser";
import { type Inquiry, type Review, ask, deleteReview, loadProductInquiries, loadReviews, writeReview } from "@/lib/community";

const day = (s: string) => s.slice(0, 10).replace(/-/g, ".");
function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return <span className="stars" style={{ fontSize: size }} role="img" aria-label={n ? `별점 ${n}점` : "아직 별점 없음"}>{"★★★★★".slice(0, n)}<span className="starsOff">{"★★★★★".slice(n)}</span></span>;
}

export default function Community({ productId }: { productId: string }) {
  const user = useUser();
  const [tab, setTab] = useState<"review" | "qna">("review");
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [qna, setQna] = useState<Inquiry[] | null>(null);
  const [writing, setWriting] = useState(false);
  const reload = useCallback(async () => {
    const [r, q] = await Promise.all([loadReviews(productId), loadProductInquiries(productId)]);
    setReviews(r); setQna(q);
  }, [productId]);
  useEffect(() => { if (user !== undefined) reload(); }, [user, reload]);

  const mine = reviews?.find((r) => user && r.user_id === user.id);
  const avg = reviews && reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  const login = `/login?next=${encodeURIComponent(`/products/${productId}`)}`;

  return (
    <section className="section" aria-label="리뷰와 문의">
      <div role="tablist" className="segTabs" aria-label="리뷰·문의" onKeyDown={tabKeys}>
        <button role="tab" aria-selected={tab === "review"} tabIndex={tab === "review" ? 0 : -1} onClick={() => { setTab("review"); setWriting(false); }}>리뷰 {reviews?.length ?? ""}</button>
        <button role="tab" aria-selected={tab === "qna"} tabIndex={tab === "qna" ? 0 : -1} onClick={() => { setTab("qna"); setWriting(false); }}>상품 문의 {qna?.length ?? ""}</button>
      </div>

      {tab === "review" ? (
        <div role="tabpanel">
          <div className="card reviewHead">
            <div><b className="num reviewAvg">{avg ? avg.toFixed(1) : "-"}</b><Stars n={Math.round(avg)} size={16} /><span className="caption"> · {reviews?.length ?? 0}개</span></div>
            {user ? !writing && <button className="btn btnSecondary" onClick={() => setWriting(true)}>{mine ? "내 리뷰 수정" : "리뷰 쓰기"}</button>
              : <Link href={login} className="btn btnSecondary">로그인하고 리뷰 쓰기</Link>}
          </div>
          {writing && <ReviewForm initial={mine} productId={productId} onDone={() => { setWriting(false); reload(); }} onCancel={() => setWriting(false)} />}
          {reviews === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 80, marginTop: 10 }} /> : reviews.length === 0 ? (
            <p className="caption" style={{ padding: "16px 4px" }}>아직 리뷰가 없어요. 첫 리뷰를 남겨 주세요.</p>
          ) : (
            <ul className="postList">{reviews.map((r) => (
              <li key={r.id} className="card post">
                <div className="rowBetween"><span><Stars n={r.rating} /> <b>{r.author_name}</b></span><span className="caption num">{day(r.created_at)}</span></div>
                <p className="postBody">{r.body}</p>
                {user && r.user_id === user.id && (
                  <button className="linkBtn cancelLink" style={{ marginTop: 6 }} onClick={async () => { await deleteReview(r.id); reload(); }}>삭제</button>
                )}
              </li>
            ))}</ul>
          )}
        </div>
      ) : (
        <div role="tabpanel">
          <div className="card reviewHead">
            <span className="caption">상품·보관·배송 시기 등을 물어보세요. 답변은 판매자가 남겨요.</span>
            {user ? !writing && <button className="btn btnSecondary" onClick={() => setWriting(true)}>문의하기</button>
              : <Link href={login} className="btn btnSecondary">로그인하고 문의</Link>}
          </div>
          {writing && <AskForm productId={productId} onDone={() => { setWriting(false); reload(); }} onCancel={() => setWriting(false)} />}
          {qna === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 80, marginTop: 10 }} /> : qna.length === 0 ? (
            <p className="caption" style={{ padding: "16px 4px" }}>아직 문의가 없어요.</p>
          ) : (
            <ul className="postList">{qna.map((q) => (
              <li key={q.id} className="card post">
                <div className="rowBetween"><span>{q.answer ? <span className="pill pillGreen">답변 완료</span> : <span className="pill">답변 대기</span>} {q.is_secret && <span className="pill">비밀글</span>} <b>{q.title}</b></span>
                  <span className="caption num">{q.author_name} · {day(q.created_at)}</span></div>
                {q.body && <p className="postBody">{q.body}</p>}
                {q.answer && <div className="answerBox"><b>판매자 답변</b><p>{q.answer}</p></div>}
              </li>
            ))}</ul>
          )}
        </div>
      )}
    </section>
  );
}

function ReviewForm({ productId, initial, onDone, onCancel }: { productId: string; initial?: Review; onDone: () => void; onCancel: () => void }) {
  const [rating, setRating] = useState(initial?.rating ?? 5);
  const [body, setBody] = useState(initial?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save() {
    if (body.trim().length < 10) return setErr("10자 이상 적어 주세요.");
    setBusy(true); const e = await writeReview(productId, rating, body); setBusy(false);
    if (e) return setErr(e);
    onDone();
  }
  return (
    <div className="card panel" style={{ marginTop: 10 }}>
      <div role="radiogroup" aria-label="별점" className="starPick">
        {[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n}점`} className={n <= rating ? "on" : ""} onClick={() => setRating(n)}>★</button>)}
      </div>
      <textarea className="input textarea" rows={4} maxLength={1000} placeholder="맛, 신선도, 양은 어땠나요? (10자 이상)" value={body} onChange={(e) => { setBody(e.target.value); setErr(""); }} aria-label="리뷰 내용" />
      <p className="caption" style={{ textAlign: "right" }}>{body.length}/1000 · 이름은 가려져서 보여요 (예: 정*현)</p>
      {err && <p className="errText" role="alert">{err}</p>}
      <div className="btnRow" style={{ marginTop: 8 }}>
        <button className="btn btnSecondary" onClick={onCancel}>닫기</button>
        <button className="btn btnPrimary" disabled={busy} onClick={save}>{busy ? "저장 중…" : "리뷰 등록"}</button>
      </div>
    </div>
  );
}

export function AskForm({ productId, onDone, onCancel }: { productId?: string; onDone: () => void; onCancel: () => void }) {
  const personal = !productId;
  const [category, setCategory] = useState(personal ? "배송" : "상품");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [secret, setSecret] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save() {
    if (title.trim().length < 2) return setErr("제목을 적어 주세요.");
    if (body.trim().length < 5) return setErr("내용을 5자 이상 적어 주세요.");
    setBusy(true);
    const e = await ask({ kind: personal ? "personal" : "product", productId, category, title, body, secret });
    setBusy(false);
    if (e) return setErr(e);
    onDone();
  }
  return (
    <div className="card panel" style={{ marginTop: 10 }}>
      {personal && (
        <div role="radiogroup" aria-label="문의 종류" className="chips" style={{ marginBottom: 8 }}>
          {["배송", "결제", "구독", "상품", "기타"].map((c) => <button key={c} role="radio" aria-checked={category === c} className="chip" onClick={() => setCategory(c)}>{c}</button>)}
        </div>
      )}
      <input className="input" maxLength={80} placeholder="제목" value={title} onChange={(e) => { setTitle(e.target.value); setErr(""); }} aria-label="문의 제목" />
      <textarea className="input textarea" style={{ marginTop: 8 }} rows={4} maxLength={2000} placeholder="문의 내용을 적어 주세요. 연락처·주소 같은 개인정보는 적지 말아 주세요." value={body} onChange={(e) => { setBody(e.target.value); setErr(""); }} aria-label="문의 내용" />
      {!personal && (
        <label className="agreeSingle" style={{ padding: "8px 0 0" }}><input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} /><span>비밀글로 쓰기 (나와 판매자만 볼 수 있어요)</span></label>
      )}
      {personal && <p className="caption" style={{ marginTop: 6 }}>1:1 문의는 나와 판매자만 볼 수 있어요.</p>}
      {err && <p className="errText" role="alert">{err}</p>}
      <div className="btnRow" style={{ marginTop: 8 }}>
        <button className="btn btnSecondary" onClick={onCancel}>닫기</button>
        <button className="btn btnPrimary" disabled={busy} onClick={save}>{busy ? "등록 중…" : "문의 등록"}</button>
      </div>
    </div>
  );
}
