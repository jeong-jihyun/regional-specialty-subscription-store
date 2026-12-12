"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { won } from "@/lib/catalog";
import { useUser } from "@/lib/useUser";
import { kDate, kstToday } from "@/lib/subscription";
import { type CartLine, type ProductLite, MAX_CART_QTY, cartTotals, loadCart, oneTimeShipDate, setCartQty } from "@/lib/shop";
import Icon from "@/components/Icon";
import Photo from "@/components/Photo";

export default function Cart({ products }: { products: Record<string, ProductLite> }) {
  const user = useUser();
  const [lines, setLines] = useState<CartLine[] | null>(null);
  const reload = useCallback(async () => setLines((await loadCart(user)).filter((l) => products[l.product_id])), [user, products]);
  useEffect(() => { if (user !== undefined) reload(); }, [user, reload]);
  const t = useMemo(() => cartTotals(lines ?? [], products), [lines, products]);
  const ship = useMemo(() => oneTimeShipDate(kstToday()), []);

  async function change(id: string, qty: number) {
    setLines((v) => (v ?? []).map((l) => (l.product_id === id ? { ...l, qty } : l)).filter((l) => l.qty > 0));
    await setCartQty(user, id, qty);
  }

  return (
    <main id="main" tabIndex={-1} className="page detail">
      <h1 className="title">장바구니</h1>
      <p className="sub">1회 구매 상품을 모아 한 번에 주문해요. 정기구독은 상품 화면에서 바로 신청해요.</p>
      {lines === null ? <div className="skeleton section" style={{ height: 200 }} /> : lines.length === 0 ? (
        <div className="card empty section"><b>장바구니가 비어 있어요</b>상품 화면에서 &lsquo;1회 구매&rsquo;를 고르면 여기에 담겨요.
          <div style={{ marginTop: 14 }}><Link href="/browse" className="btn btnPrimary">제철 상품 둘러보기</Link></div></div>
      ) : (
        <div className="subGrid section">
          <ul className="cartList subMain" aria-label="담은 상품">
            {lines.map((l) => { const p = products[l.product_id]; return (
              <li key={l.product_id} className="card cartItem">
                <Link href={`/products/${p.id}`} className={`sumPhoto tone-${p.tone}`}><Photo k={p.id} src={p.image} emoji={p.emoji} alt="" className="cover" sizes="64px" /></Link>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <b className="ellipsis" style={{ display: "block" }}>{p.name}</b>
                  <span className="caption ellipsis" style={{ display: "block" }}>{p.weight}</span>
                  <div className="rowBetween" style={{ marginTop: 8 }}>
                    <div className="qty qtySm">
                      <button className="iconBtn" aria-label={l.qty <= 1 ? `${p.name} 장바구니에서 빼기` : `${p.name} 수량 줄이기`} onClick={() => change(p.id, l.qty - 1)}>{l.qty <= 1 ? <Icon name="close" size={16} /> : "−"}</button>
                      <b className="num" aria-live="polite">{l.qty}</b>
                      <button className="iconBtn" aria-label={`${p.name} 수량 늘리기`} disabled={l.qty >= MAX_CART_QTY} onClick={() => change(p.id, l.qty + 1)}>+</button>
                    </div>
                    <b className="num">{won(p.price * l.qty)}</b>
                  </div>
                </div>
              </li>
            ); })}
          </ul>
          <aside className="subAside">
            <section className="card summary" aria-label="결제 예정 금액">
              <div className="priceBox" style={{ marginTop: 0 }}>
                <div><span>상품 금액</span><b className="num">{won(t.items)}</b></div>
                <div><span>배송비 (한 상자로 함께)</span><b className="num">{won(t.ship)}</b></div>
                <div className="total"><span>결제 예정</span><b className="num">{won(t.total)}</b></div>
              </div>
              <p className="caption" style={{ padding: "0 16px 14px" }}>지금 주문하면 {kDate(ship)} 출고 예정이에요.</p>
            </section>
          </aside>
        </div>
      )}
      {lines && lines.length > 0 && (
        <div className="ctaBar"><div className="ctaInner">
          <Link href={user ? "/checkout" : "/login?next=/checkout"} className="btn btnPrimary btnBlock">{user ? "주문하기" : "로그인하고 주문하기"} · {won(t.total)}</Link>
        </div></div>
      )}
    </main>
  );
}
