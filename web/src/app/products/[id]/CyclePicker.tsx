"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CYCLE_LABEL, Cycle, Product, won } from "@/lib/catalog";
import { addToCart } from "@/lib/shop";
import { useUser } from "@/lib/useUser";

type Choice = Cycle | "once";

export default function CyclePicker({ p }: { p: Product }) {
  const [c, setC] = useState<Choice>(p.cycles[0]);
  const [msg, setMsg] = useState("");
  const router = useRouter();
  const user = useUser();
  const [busy, setBusy] = useState(false);
  async function buyOnce() { setBusy(true); await addToCart(user, p.id, 1); setBusy(false); router.push("/cart"); }
  const once = c === "once";
  const ship = once ? (p.shippingFee || 3000) : p.shippingFee;
  const options: { v: Choice; t: string; d: string }[] = [
    ...p.cycles.map((v) => ({ v, t: `정기구독 · ${CYCLE_LABEL[v]}`, d: v === "monthly" ? "한 달에 한 번 배송" : v === "biweekly" ? "2주마다 배송" : "매주 배송" })),
    { v: "once", t: "1회 구매", d: "정기구독 없이 한 번만 주문" },
  ];
  return (
    <section className="section" aria-labelledby="cycle-title">
      <div className="sectionHead"><h2 id="cycle-title">배송 방식을 선택하세요</h2></div>
      <div role="radiogroup" aria-labelledby="cycle-title" style={{ display: "grid", gap: 8 }}>
        {options.map((o) => (
          <button key={o.v} role="radio" aria-checked={c === o.v} className="option" onClick={() => { setC(o.v); setMsg(""); }}>
            <span className="radioDot" aria-hidden />
            <span><b>{o.t}</b><span className="caption" style={{ display: "block" }}>{o.d}</span></span>
          </button>
        ))}
      </div>

      <div className="card priceBox" aria-live="polite">
        <div><span>상품 금액</span><b className="num">{won(p.price)}</b></div>
        <div><span>배송비</span><b className="num">{ship ? won(ship) : "무료"}</b></div>
        <div className="total"><span>{once ? "결제 금액" : "회차당 결제 금액"}</span><b className="num">{won(p.price + ship)}</b></div>
        {!once && <p className="caption">{CYCLE_LABEL[c as Cycle]} · 출고 2일 전 결제 · 언제든 건너뛰기/해지 가능</p>}
      </div>

      <div className="ctaBar">
        <div className="ctaInner">
          <button className="btn btnPrimary btnBlock" disabled={busy || user === undefined} onClick={() => once ? buyOnce() : router.push(`/subscribe/${p.id}?cycle=${c}`)}>
            {once ? "장바구니에 담기" : "정기구독 시작"} · {won(p.price + ship)}
          </button>
          {msg && <p className="caption" role="status" style={{ textAlign: "center", marginTop: 6 }}>{msg}</p>}
        </div>
      </div>
    </section>
  );
}
