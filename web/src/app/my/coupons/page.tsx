"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { won } from "@/lib/catalog";
import { useUser } from "@/lib/useUser";
import { type Coupon, benefit, claimCoupon, loadMyCoupons } from "@/lib/community";
import Icon from "@/components/Icon";

const day = (s: string) => s.slice(0, 10).replace(/-/g, ".");

export default function Page() {
  const user = useUser();
  const [list, setList] = useState<Coupon[] | null>(null);
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState("");
  const reload = useCallback(async () => { const r = await loadMyCoupons(); setList(r.list); setErr(r.error); }, []);
  useEffect(() => { if (user) reload(); }, [user, reload]);

  async function claim() {
    if (!code.trim()) return setErr("쿠폰 코드를 입력해 주세요.");
    setBusy(true); setErr(""); setOk("");
    const r = await claimCoupon(code); setBusy(false);
    if (r.error) return setErr(r.error);
    setOk(`'${r.title}' 쿠폰을 받았어요`); setCode(""); reload();
  }

  if (user === undefined) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 200 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page"><h1 className="title">쿠폰</h1>
      <section className="card soon section"><h2 className="soonTitle">로그인하면 쿠폰을 받을 수 있어요</h2>
        <Link href="/login?next=/my/coupons" className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인</Link></section></main>
  );
  const now = Date.now();
  return (
    <main id="main" tabIndex={-1} className="page">
      <Link href="/my" className="btn btnGhost backLink"><Icon name="back" size={18} />마이</Link>
      <h1 className="title">쿠폰</h1>
      <p className="sub">첫 구독 쿠폰은 가입하면 자동으로 들어와요. 받은 코드가 있으면 아래에 입력하세요.</p>
      <div className="card codeRow section">
        <input className="input" placeholder="쿠폰 코드 (예: SANJI3000)" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(""); }} aria-label="쿠폰 코드" />
        <button className="btn btnPrimary" disabled={busy} onClick={claim}>{busy ? "확인 중…" : "받기"}</button>
      </div>
      <div aria-live="polite">{ok && <p className="okText">{ok}</p>}</div>
      {err && <p className="errText" role="alert">{err}</p>}
      <section className="section">
        {list === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 120 }} /> : list.length === 0 ? (
          <div className="card empty"><b>받은 쿠폰이 없어요</b></div>
        ) : (
          <div className="subList">{list.map((c) => {
            const expired = new Date(c.expires_at).getTime() < now;
            return (
              <article key={c.id} className={`card couponCard${c.used_at || expired ? " subOff" : ""}`}>
                <b className="couponValue num">{benefit(c)}</b>
                <b className="ellipsis" style={{ display: "block" }}>{c.title}</b>
                <span className="caption" style={{ display: "block" }}>
                  {c.target === "first_sub" ? "첫 정기구독 신청 때 첫 회차에 적용" : `1회 구매 주문에 적용${c.min_amount ? ` · ${won(c.min_amount)} 이상` : ""}`}
                </span>
                <span className="caption num">{c.used_at ? `사용함 ${day(c.used_at)}` : expired ? "기간 지남" : `${day(c.expires_at)}까지`}</span>
              </article>
            );
          })}</div>
        )}
      </section>
    </main>
  );
}
