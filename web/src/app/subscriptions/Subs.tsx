"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CYCLE_LABEL, won } from "@/lib/catalog";
import { useUser } from "@/lib/useUser";
import { PAY_LABEL, type Sub, changeDeadline, kDate, statusOf } from "@/lib/subscription";
import { loadMySubs } from "@/lib/subsApi";
import Icon from "@/components/Icon";
import Photo from "@/components/Photo";

export default function Subs() {
  const user = useUser();
  const [list, setList] = useState<Sub[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!user) return;
    loadMySubs().then(({ list, error }) => { setList(list); setErr(error); });
  }, [user]);

  if (user === undefined) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 200 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page">
      <h1 className="title">나의 구독</h1>
      <p className="sub">다음 결제일·출고일을 한 화면에서 확인해요.</p>
      <section className="card soon section">
        <span className="soonIcon"><Icon name="box" size={28} /></span>
        <h2 className="soonTitle">로그인하면 구독을 볼 수 있어요</h2>
        <Link href="/login?next=/subscriptions" className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인 / 회원가입</Link>
      </section>
    </main>
  );

  const live = list?.filter((s) => s.status !== "canceled") ?? [];
  const ended = list?.filter((s) => s.status === "canceled") ?? [];
  return (
    <main id="main" tabIndex={-1} className="page">
      <h1 className="title">나의 구독</h1>
      <p className="sub">구독을 눌러 건너뛰기·변경·일시정지·해지를 할 수 있어요.</p>
      <section className="section">
        {list === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 160 }} /> : live.length === 0 ? (
          <div className="card empty"><b>{err ? "구독을 불러오지 못했어요" : "구독 중인 상품이 없어요"}</b>{err || "제철 상품을 골라 정기배송을 시작해 보세요."}
            <div style={{ marginTop: 14 }}><Link href="/browse" className="btn btnPrimary">제철 상품 둘러보기</Link></div></div>
        ) : <div className="subList">{live.map((s) => <SubCard key={s.id} s={s} />)}</div>}
      </section>
      {ended.length > 0 && (
        <section className="section">
          <div className="sectionHead"><h2>지난 구독</h2></div>
          <div className="subList">{ended.map((s) => <SubCard key={s.id} s={s} />)}</div>
        </section>
      )}
    </main>
  );
}

function SubCard({ s }: { s: Sub }) {
  const st = statusOf(s);
  const off = s.status === "canceled";
  return (
    <Link href={`/subscriptions/${s.id}`} className={`card subCard${off ? " subOff" : ""}`}>
      <div className="sumHead">
        <div className="sumPhoto tone-green"><Photo k={s.product_id} emoji="" alt="" className="cover" sizes="64px" /></div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="rowBetween"><b className="ellipsis">{s.product_name}</b><span className={`pill ${st.tone}`}>{st.label}</span></div>
          <span className="caption">{CYCLE_LABEL[s.cycle]} · {s.qty}개 · <span className="num">{s.code}</span></span>
        </div>
      </div>
      {!off && (
        <div className="infoList sumList">
          <div><span>{s.status === "paused" ? "재개 후 첫 출고" : s.cancel_at ? "마지막 출고" : "다음 출고"}</span><b>{kDate(s.next_ship)}</b></div>
          {!s.cancel_at && <div><span>다음 결제</span><b>{kDate(s.next_charge)} · {won(s.amount)}</b></div>}
          {s.status === "active" && !s.cancel_at && <div><span>변경 마감</span><b>{kDate(changeDeadline(s.next_ship))}</b></div>}
          {s.pay_failed_for && <div><span className="warnText" style={{ margin: 0 }}>결제 실패</span><b className="warnText ellipsis" style={{ margin: 0 }}>{kDate(s.pay_failed_for)} 출고 보류 · 다시 결제 필요</b></div>}
          <div><span>배송지·결제</span><b className="ellipsis">{s.address?.label} · {PAY_LABEL[s.pay_method]}{s.pay_test_fail ? " (실패 시험)" : ""}</b></div>
        </div>
      )}
    </Link>
  );
}
