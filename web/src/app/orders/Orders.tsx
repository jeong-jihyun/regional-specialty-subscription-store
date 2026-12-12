"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { won } from "@/lib/catalog";
import { useUser } from "@/lib/useUser";
import { PAY_LABEL, addDays, kDate, kstToday } from "@/lib/subscription";
import { type Order, cancelOrder, loadOrders } from "@/lib/shop";
import { type Delay, loadDelays } from "@/lib/subsApi";

export default function Orders() {
  const user = useUser();
  const today = useMemo(() => kstToday(), []);
  const [list, setList] = useState<Order[] | null>(null);
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [delays, setDelays] = useState<Delay[]>([]);
  const reload = useCallback(async () => { const [r, d] = await Promise.all([loadOrders(), loadDelays()]); setList(r.list); setErr(r.error); setDelays(d); }, []);
  useEffect(() => { if (user) reload(); }, [user, reload]);

  async function cancel(o: Order) {
    setBusy(true); const e = await cancelOrder(o.id); setBusy(false); setAsk("");
    if (e) { setErr(e); return; }
    setToast(`${o.code} 주문을 취소했어요 (모의 환불)`); reload();
  }

  if (user === undefined) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 200 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page"><h1 className="title">주문 내역</h1>
      <section className="card soon section"><h2 className="soonTitle">로그인하면 주문 내역을 볼 수 있어요</h2>
        <Link href="/login?next=/orders" className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인</Link></section></main>
  );
  return (
    <main id="main" tabIndex={-1} className="page">
      <h1 className="title">주문 내역</h1>
      <p className="sub">1회 구매 주문이에요. 출고 전날까지 취소할 수 있어요. 정기구독은 &lsquo;구독&rsquo;에서 관리해요.</p>
      <div aria-live="polite">{toast && <p className="toastBar">{toast}</p>}</div>
      {err && <p className="errText" role="alert">{err}</p>}
      <section className="section">
        {list === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 160 }} /> : list.length === 0 ? (
          <div className="card empty"><b>주문 내역이 없어요</b>상품 화면에서 &lsquo;1회 구매&rsquo;로 장바구니에 담아 주문해 보세요.
            <div style={{ marginTop: 14 }}><Link href="/browse" className="btn btnPrimary">상품 둘러보기</Link></div></div>
        ) : (
          <div className="subList">
            {list.map((o) => {
              const canCancel = o.status === "paid" && o.ship_date > today;
              const shipped = o.status === "paid" && o.ship_date <= today;
              return (
                <article key={o.id} className={`card orderCard${o.status === "canceled" ? " subOff" : ""}`}>
                  <div className="rowBetween"><b className="num">{o.code}</b>
                    <span className={`pill ${o.status === "canceled" ? "" : shipped ? "pillGreen" : "pillWarn"}`}>{o.status === "canceled" ? "취소됨" : shipped ? "출고됨" : "결제 완료"}</span></div>
                  <ul className="orderLines" style={{ padding: "8px 0" }}>
                    {o.items.map((i) => <li key={i.product_id}><span className="ellipsis">{i.name} × {i.qty}</span><span className="num">{won(i.price * i.qty)}</span></li>)}
                  </ul>
                  <div className="infoList sumList" style={{ padding: 0 }}>
                    <div><span>결제</span><b>{won(o.amount)} · {PAY_LABEL[o.pay_method]} (모의)</b></div>
                    {(o.discount ?? 0) > 0 && <div><span>쿠폰 할인</span><b>−{won(o.discount!)}</b></div>}
                    {o.status === "paid" && delays.find((d) => d.kind === "order" && d.ref_id === o.id && d.ship_date === o.ship_date) && (
                      <div><span className="warnText" style={{ margin: 0 }}>출고 지연</span><b className="warnText" style={{ margin: 0 }}>{delays.find((d) => d.kind === "order" && d.ref_id === o.id)!.reason}</b></div>
                    )}
                    <div><span>{o.status === "canceled" ? "취소일" : "출고 예정"}</span><b>{o.status === "canceled" ? kDate((o.canceled_at ?? o.created_at).slice(0, 10)) : kDate(o.ship_date)}</b></div>
                    <div><span>배송지</span><b className="ellipsis">{o.address?.label} · {o.address?.recipient}</b></div>
                  </div>
                  {canCancel && (ask === o.id ? (
                    <div className="cancelAsk">
                      <p className="caption">정말 취소할까요? 결제 금액 {won(o.amount)}이 환불(모의)돼요.</p>
                      <div className="btnRow" style={{ marginTop: 8 }}>
                        <button className="btn btnSecondary" onClick={() => setAsk("")}>아니요</button>
                        <button className="btn btnDanger" disabled={busy} onClick={() => cancel(o)}>{busy ? "취소 중…" : "주문 취소"}</button>
                      </div>
                    </div>
                  ) : <button className="linkBtn cancelLink" onClick={() => setAsk(o.id)}>주문 취소 ({kDate(addDays(o.ship_date, -1), false)}까지)</button>)}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
