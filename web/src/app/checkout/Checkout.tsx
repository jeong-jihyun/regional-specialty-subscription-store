"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { won } from "@/lib/catalog";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useUser } from "@/lib/useUser";
import { PAY_LABEL, type PayMethod, kDate, kstToday } from "@/lib/subscription";
import { type CartLine, type ProductLite, cartTotals, loadCart, oneTimeShipDate, placeOrder } from "@/lib/shop";
import type { Address } from "@/app/my/My";
import Icon from "@/components/Icon";
import { type Coupon, benefit, discountOf, loadMyCoupons, usable } from "@/lib/community";

export default function Checkout({ products, buy }: { products: Record<string, ProductLite>; buy?: string }) {
  const user = useUser();
  const [lines, setLines] = useState<CartLine[] | null>(null);
  const [addrs, setAddrs] = useState<Address[] | null>(null);
  const [addrId, setAddrId] = useState("");
  const [pay, setPay] = useState<PayMethod | "">("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ code: string; amount: number; ship_date: string } | null>(null);
  const ship = useMemo(() => oneTimeShipDate(kstToday()), []);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [coupon, setCoupon] = useState("");

  useEffect(() => {
    if (!user) return;
    // 바로 구매: 그 상품 1개만 (장바구니는 그대로)
    if (buy) setLines([{ product_id: buy, qty: 1 }]);
    else loadCart(user).then((l) => setLines(l.filter((x) => products[x.product_id])));
    loadMyCoupons().then((r) => setCoupons(r.list));
    supabaseBrowser().from("store_addresses").select("*").order("is_default", { ascending: false }).order("created_at").then(({ data }) => {
      const list = (data ?? []) as Address[]; setAddrs(list); setAddrId(list[0]?.id ?? "");
    });
  }, [user, products, buy]);
  const t = useMemo(() => cartTotals(lines ?? [], products), [lines, products]);
  const okCoupons = usable(coupons, "order", t.items);
  const picked = okCoupons.find((c) => c.code === coupon);
  const disc = discountOf(picked, t.items);
  const pay_total = t.total - disc;

  async function submit() {
    if (!addrId) return setErr("배송지를 선택해 주세요.");
    if (!pay) return setErr("결제수단을 골라 주세요.");
    if (!agree) return setErr("주문 내용을 확인하고 동의해 주세요.");
    setBusy(true); setErr("");
    const r = await placeOrder(lines ?? [], addrId, pay, picked?.code);
    setBusy(false);
    if (r.error) return setErr(r.error);
    setDone(r.done!); window.scrollTo({ top: 0 });
  }

  if (user === undefined) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 300 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page"><section className="card soon section">
      <h1 className="soonTitle">로그인이 필요해요</h1>
      <Link href={`/login?next=${encodeURIComponent(buy ? `/checkout?buy=${buy}` : "/checkout")}`} className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인</Link>
    </section></main>
  );
  if (done) return (
    <main id="main" tabIndex={-1} className="page">
      <section className="card doneCard">
        <span className="soonIcon"><Icon name="check" size={28} /></span>
        <h1 className="title">주문이 완료됐어요</h1>
        <p className="sub">주문 번호 <b className="num">{done.code}</b> · {won(done.amount)} 결제(모의)</p>
        <p className="caption">{kDate(done.ship_date)} 출고 예정 · 출고 전날까지 주문 내역에서 취소할 수 있어요.</p>
      </section>
      <div className="btnRow section">
        <Link href="/browse" className="btn btnSecondary">더 둘러보기</Link>
        <Link href="/orders" className="btn btnPrimary">주문 내역 보기</Link>
      </div>
    </main>
  );
  if (lines !== null && lines.length === 0) return (
    <main id="main" tabIndex={-1} className="page"><div className="card empty section"><b>주문할 상품이 없어요</b>장바구니에 상품을 먼저 담아 주세요.
      <div style={{ marginTop: 14 }}><Link href="/browse" className="btn btnPrimary">상품 둘러보기</Link></div></div></main>
  );

  return (
    <main id="main" tabIndex={-1} className="page detail">
      <Link href={buy ? `/products/${buy}` : "/cart"} className="btn btnGhost backLink"><Icon name="back" size={18} />{buy ? "상품으로" : "장바구니"}</Link>
      <h1 className="title">주문하기</h1>
      <div className="subGrid section">
        <div className="subMain">
          <section aria-labelledby="ad-title">
            <div className="sectionHead"><h2 id="ad-title">배송지</h2><Link href={`/my/address?back=${encodeURIComponent(buy ? `/checkout?buy=${buy}` : "/checkout")}`}>+ 새 배송지</Link></div>
            {addrs === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 100 }} /> : addrs.length === 0 ? (
              <div className="card empty"><b>등록된 배송지가 없어요</b><div style={{ marginTop: 12 }}><Link href={`/my/address?back=${encodeURIComponent(buy ? `/checkout?buy=${buy}` : "/checkout")}`} className="btn btnPrimary">배송지 등록</Link></div></div>
            ) : (
              <div role="radiogroup" aria-labelledby="ad-title" style={{ display: "grid", gap: 8 }}>
                {addrs.map((a) => (
                  <button key={a.id} role="radio" aria-checked={addrId === a.id} className="option" onClick={() => { setAddrId(a.id); setErr(""); }}>
                    <span className="radioDot" aria-hidden />
                    <span style={{ minWidth: 0 }}><b>{a.label}</b> <span className="caption">{a.recipient}</span>
                      <span className="caption ellipsis" style={{ display: "block" }}>({a.zip}) {a.addr1} {a.addr2}</span></span>
                  </button>
                ))}
              </div>
            )}
          </section>
          <section className="section" aria-labelledby="pm-title">
            <div className="sectionHead"><h2 id="pm-title">결제수단</h2><span className="pill">모의 결제</span></div>
            <div role="radiogroup" aria-labelledby="pm-title" style={{ display: "grid", gap: 8 }}>
              {(Object.keys(PAY_LABEL) as PayMethod[]).map((m) => (
                <button key={m} role="radio" aria-checked={pay === m} className="option" onClick={() => { setPay(m); setErr(""); }}><span className="radioDot" aria-hidden /><b>{PAY_LABEL[m]}</b></button>
              ))}
            </div>
            <p className="caption" style={{ marginTop: 8 }}>카드번호 등 결제 정보는 받지도 저장하지도 않아요. 실제 결제는 일어나지 않습니다.</p>
          </section>
          <section className="section" aria-labelledby="cp-title">
            <div className="sectionHead"><h2 id="cp-title">쿠폰</h2><Link href="/my/coupons">코드 입력</Link></div>
            {okCoupons.length === 0 ? <p className="caption">이 주문에 쓸 수 있는 쿠폰이 없어요.</p> : (
              <div role="radiogroup" aria-labelledby="cp-title" style={{ display: "grid", gap: 8 }}>
                <button role="radio" aria-checked={!picked} className="option" onClick={() => setCoupon("")}><span className="radioDot" aria-hidden /><b>쿠폰 안 씀</b></button>
                {okCoupons.map((c) => (
                  <button key={c.code} role="radio" aria-checked={picked?.code === c.code} className="option" onClick={() => setCoupon(c.code)}>
                    <span className="radioDot" aria-hidden /><span style={{ minWidth: 0 }}><b>{c.title}</b><span className="caption" style={{ display: "block" }}>{benefit(c)} · −{won(discountOf(c, t.items))}</span></span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
        <aside className="subAside">
          <section className="card summary" aria-label="주문 요약">
            <ul className="orderLines">
              {(lines ?? []).map((l) => <li key={l.product_id}><span className="ellipsis">{products[l.product_id].name} × {l.qty}</span><b className="num">{won(products[l.product_id].price * l.qty)}</b></li>)}
            </ul>
            <div className="priceBox" style={{ marginTop: 0 }}>
              <div><span>배송비</span><b className="num">{won(t.ship)}</b></div>
              {disc > 0 && <div><span>쿠폰 할인</span><b className="num">−{won(disc)}</b></div>}
              <div className="total"><span>결제 금액</span><b className="num">{won(pay_total)}</b></div>
            </div>
            <p className="caption" style={{ padding: "0 16px 14px" }}>{kDate(ship)} 출고 예정 · 출고 전날까지 취소 가능</p>
          </section>
          <label className="card agreeSingle section">
            <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setErr(""); }} />
            <span>[필수] 주문 내용을 확인했고, 결제(모의)와 <Link href="/terms" target="_blank" className="linkBtn">이용약관</Link>·<Link href="/privacy" target="_blank" className="linkBtn">개인정보 수집·이용</Link>에 동의해요</span>
          </label>
        </aside>
      </div>
      <div className="ctaBar">
        {err && <p className="errText ctaErr" role="alert">{err}</p>}
        <div className="ctaInner"><button className="btn btnPrimary btnBlock" disabled={busy || lines === null} onClick={submit}>{busy ? "결제 중…" : `${won(pay_total)} 결제하기`}</button></div>
      </div>
    </main>
  );
}
