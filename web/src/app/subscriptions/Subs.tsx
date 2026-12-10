"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CYCLE_LABEL, won, type Cycle } from "@/lib/catalog";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useUser } from "@/lib/useUser";
import { PAY_LABEL, type PayMethod, changeDeadline, kDate } from "@/lib/subscription";
import Icon from "@/components/Icon";
import Photo from "@/components/Photo";

type Sub = {
  id: string; code: string; product_id: string; product_name: string; cycle: Cycle; qty: number; amount: number;
  next_ship: string; next_charge: string; pay_method: PayMethod; pay_test_fail: boolean; status: "active" | "paused" | "canceled";
  address: { label: string; recipient: string };
};
const STATUS = { active: "구독 중", paused: "일시정지", canceled: "해지" };

export default function Subs() {
  const user = useUser();
  const [list, setList] = useState<Sub[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!user) return;
    supabaseBrowser().from("store_subscriptions").select("*").order("created_at", { ascending: false }).then(({ data, error }) => {
      if (error) { setList([]); setErr(error.code === "42P01" || error.code === "PGRST205" ? "구독 기능을 준비 중이에요. (서버 설정 전)" : "구독 목록을 불러오지 못했어요. 새로고침해 주세요."); return; }
      setList(data as Sub[]);
    });
  }, [user]);

  if (user === undefined) return <main className="page"><div className="skeleton" style={{ height: 200 }} /></main>;
  if (!user) return (
    <main className="page">
      <h1 className="title">나의 구독</h1>
      <p className="sub">다음 결제일·출고일을 한 화면에서 확인해요.</p>
      <section className="card soon section">
        <span className="soonIcon"><Icon name="box" size={28} /></span>
        <h2 className="soonTitle">로그인하면 구독을 볼 수 있어요</h2>
        <Link href="/login?next=/subscriptions" className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인 / 회원가입</Link>
      </section>
    </main>
  );

  return (
    <main className="page">
      <h1 className="title">나의 구독</h1>
      <p className="sub">다음 결제일·출고일을 확인해요. 건너뛰기·변경·해지는 다음 단계(4단계)에서 열려요.</p>
      <section className="section">
        {list === null ? <div className="skeleton" style={{ height: 160 }} /> : list.length === 0 ? (
          <div className="card empty"><b>아직 구독이 없어요</b>{err || "제철 상품을 골라 정기배송을 시작해 보세요."}
            <div style={{ marginTop: 14 }}><Link href="/browse" className="btn btnPrimary">제철 상품 둘러보기</Link></div></div>
        ) : (
          <div className="subList">
            {list.map((s) => (
              <article key={s.id} className="card subCard">
                <div className="sumHead">
                  <div className="sumPhoto tone-green"><Photo k={s.product_id} emoji="" alt="" className="cover" sizes="64px" /></div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="rowBetween"><b className="ellipsis">{s.product_name}</b><span className={`pill ${s.status === "active" ? "pillGreen" : ""}`}>{STATUS[s.status]}</span></div>
                    <span className="caption">{CYCLE_LABEL[s.cycle]} · {s.qty}개 · <span className="num">{s.code}</span></span>
                  </div>
                </div>
                <div className="infoList sumList">
                  <div><span>다음 출고</span><b>{kDate(s.next_ship)}</b></div>
                  <div><span>다음 결제</span><b>{kDate(s.next_charge)} · {won(s.amount)}</b></div>
                  <div><span>변경 마감</span><b>{kDate(changeDeadline(s.next_ship))}</b></div>
                  <div><span>배송지·결제</span><b className="ellipsis">{s.address?.label} · {PAY_LABEL[s.pay_method]}{s.pay_test_fail ? " (실패 시험)" : ""}</b></div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
