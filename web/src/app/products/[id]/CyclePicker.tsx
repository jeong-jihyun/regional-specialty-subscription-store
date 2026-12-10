"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CYCLE_LABEL, Cycle, Product, won } from "@/lib/catalog";
import { addToCart } from "@/lib/shop";
import { useUser } from "@/lib/useUser";

// 하단 버튼 3개: 장바구니(1회 구매로 담기) · 바로 구매(1회) · 정기구독
export default function CyclePicker({ p }: { p: Product }) {
  const [c, setC] = useState<Cycle>(p.cycles[0]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const user = useUser();
  const onceShip = p.shippingFee || 3000;

  async function toCart() {
    setBusy(true); const n = await addToCart(user, p.id, 1); setBusy(false);
    setMsg(`장바구니에 담았어요 (${n}개)`);
  }
  const buyNow = () => router.push(user ? `/checkout?buy=${p.id}` : `/login?next=${encodeURIComponent(`/checkout?buy=${p.id}`)}`);

  return (
    <section className="section" aria-labelledby="cycle-title">
      <div className="sectionHead"><h2 id="cycle-title">정기구독 주기</h2></div>
      <div role="radiogroup" aria-labelledby="cycle-title" style={{ display: "grid", gap: 8 }}>
        {p.cycles.map((v) => (
          <button key={v} role="radio" aria-checked={c === v} className="option" onClick={() => setC(v)}>
            <span className="radioDot" aria-hidden />
            <span><b>{CYCLE_LABEL[v]}</b><span className="caption" style={{ display: "block" }}>{v === "monthly" ? "한 달에 한 번 배송" : v === "biweekly" ? "2주마다 배송" : "매주 배송"}</span></span>
          </button>
        ))}
      </div>

      <div className="card priceBox" aria-live="polite">
        <div><span>상품 금액</span><b className="num">{won(p.price)}</b></div>
        <div><span>정기구독 배송비</span><b className="num">{p.shippingFee ? won(p.shippingFee) : "무료"}</b></div>
        <div><span>1회 구매 배송비</span><b className="num">{won(onceShip)}</b></div>
        <div className="total"><span>정기구독 회차당</span><b className="num">{won(p.price + p.shippingFee)}</b></div>
        <p className="caption">{CYCLE_LABEL[c]} · 출고 2일 전 결제 · 언제든 건너뛰기/해지 가능</p>
      </div>

      <div className="ctaBar">
        {msg && <p className="toastInline" role="status">{msg} · <Link href="/cart">장바구니 보기</Link></p>}
        <div className="ctaInner buy3">
          <button className="btn btnSecondary" disabled={busy || user === undefined} onClick={toCart}>장바구니</button>
          <button className="btn btnSecondary" disabled={user === undefined} onClick={buyNow}>바로 구매</button>
          <button className="btn btnPrimary" onClick={() => router.push(`/subscribe/${p.id}?cycle=${c}`)}>정기구독</button>
        </div>
      </div>
    </section>
  );
}
