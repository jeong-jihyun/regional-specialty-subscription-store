"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CYCLE_LABEL, won } from "@/lib/catalog";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useUser } from "@/lib/useUser";
import { type Sub, addressFor, canChange, changeDeadline, kDate, kstToday, shipDates } from "@/lib/subscription";
import { type Delay, loadDelays, loadMySubs } from "@/lib/subsApi";
import { type Order, changeSubAddress, loadOrders } from "@/lib/shop";
import type { Address } from "@/app/my/My";
import Icon from "@/components/Icon";
import Photo from "@/components/Photo";

type Row = { date: string; kind: "sub"; sub: Sub; first: boolean } | { date: string; kind: "order"; order: Order };
const WEEKS = 8;

export default function Deliveries() {
  const user = useUser();
  const today = useMemo(() => kstToday(), []);
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [addrs, setAddrs] = useState<Address[]>([]);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");
  const [edit, setEdit] = useState("");
  const [delays, setDelays] = useState<Delay[]>([]);
  const delayOf = (kind: Delay["kind"], id: string, date: string) => delays.find((d) => d.kind === kind && d.ref_id === id && d.ship_date === date)?.reason;

  const reload = useCallback(async () => {
    const [s, o, d] = await Promise.all([loadMySubs(), loadOrders(), loadDelays()]);
    setSubs(s.list); setOrders(o.list); setErr(s.error); setDelays(d);
  }, []);
  useEffect(() => {
    if (!user) return;
    reload();
    supabaseBrowser().from("store_addresses").select("*").order("is_default", { ascending: false }).order("created_at").then(({ data }) => setAddrs((data ?? []) as Address[]));
  }, [user, reload]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);

  const rows = useMemo(() => {
    const until = shipDates(today, "weekly", WEEKS + 1)[WEEKS];
    const out: Row[] = [];
    for (const s of subs ?? []) {
      if (s.status !== "active") continue;
      const anchor = s.anchor_day ?? Number(s.first_ship.slice(8));
      const dates = s.cancel_at ? [s.next_ship] : shipDates(s.next_ship, s.cycle, 12, anchor);
      dates.filter((d) => d <= until).forEach((d, i) => out.push({ date: d, kind: "sub", sub: s, first: i === 0 }));
    }
    for (const o of orders) if (o.status === "paid" && o.ship_date >= today) out.push({ date: o.ship_date, kind: "order", order: o });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }, [subs, orders, today]);
  const paused = (subs ?? []).filter((s) => s.status === "paused");

  if (user === undefined) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 240 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page"><h1 className="title">배송</h1><p className="sub">회차별 배송 일정과 배송지를 관리해요.</p>
      <section className="card soon section"><span className="soonIcon"><Icon name="truck" size={28} /></span>
        <h2 className="soonTitle">로그인하면 배송 일정을 볼 수 있어요</h2>
        <Link href="/login?next=/deliveries" className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인</Link></section></main>
  );

  return (
    <main id="main" tabIndex={-1} className="page">
      <div className="rowBetween"><h1 className="title">배송</h1><Link href="/orders" className="linkBtn">주문 내역</Link></div>
      <p className="sub">앞으로 {WEEKS}주 동안의 출고 일정이에요. 정기배송 배송지는 출고 3일 전까지 바꿀 수 있어요.</p>
      <div aria-live="polite">{toast && <p className="toastBar"><Icon name="check" size={16} />{toast}</p>}</div>
      {err && <p className="errText" role="alert">{err}</p>}

      <section className="section">
        {subs === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 200 }} /> : rows.length === 0 ? (
          <div className="card empty"><b>예정된 배송이 없어요</b>정기구독을 시작하거나 1회 구매를 하면 여기에 일정이 보여요.
            <div style={{ marginTop: 14 }}><Link href="/browse" className="btn btnPrimary">제철 상품 둘러보기</Link></div></div>
        ) : (
          <ol className="shipTimeline">
            {rows.map((r) => r.kind === "order" ? (
              <li key={`o-${r.order.id}`} className="card shipRow">
                <div className="shipDate"><b>{kDate(r.date, false)}</b><span className="caption">{kDate(r.date).slice(-3)}</span></div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="rowBetween"><b className="ellipsis">{r.order.items.map((i) => i.name).join(", ")}</b><span className="pill">1회 구매</span></div>
                  <span className="caption ellipsis" style={{ display: "block" }}>{r.order.code} · {won(r.order.amount)} · {r.order.address?.label}</span>
                  {delayOf("order", r.order.id, r.date) && <p className="caption warnText">출고 지연 · {delayOf("order", r.order.id, r.date)}</p>}
                </div>
              </li>
            ) : (
              <li key={`s-${r.sub.id}-${r.date}`} className="card shipRow">
                <div className="shipDate"><b>{kDate(r.date, false)}</b><span className="caption">{kDate(r.date).slice(-3)}</span></div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="rowBetween">
                    <Link href={`/subscriptions/${r.sub.id}`} className="ellipsis shipName">{r.sub.product_name}</Link>
                    <span className="pill pillGreen">{CYCLE_LABEL[r.sub.cycle]}</span>
                  </div>
                  <span className="caption ellipsis" style={{ display: "block" }}>
                    {r.sub.qty}개 · 배송지 {addressFor(r.sub, r.date)?.label}{r.sub.next_address_for === r.date ? " (이번만 변경)" : ""}
                    {r.first ? (canChange(r.date, today) ? ` · 변경 마감 ${kDate(changeDeadline(r.date), false)}` : " · 준비 중") : ""}
                  </span>
                  {r.sub.pay_failed_for === r.date && <p className="caption warnText">결제 실패로 출고 보류 · <Link href={`/subscriptions/${r.sub.id}`}>다시 결제하기</Link></p>}
                  {delayOf("sub", r.sub.id, r.date) && <p className="caption warnText">출고 지연 · {delayOf("sub", r.sub.id, r.date)}</p>}
                  {r.first && (edit === r.sub.id ? (
                    <AddressPanel sub={r.sub} addrs={addrs} open={canChange(r.date, today)} onCancel={() => setEdit("")}
                      onDone={(m) => { setEdit(""); setToast(m); reload(); }} />
                  ) : <button className="linkBtn shipEdit" onClick={() => setEdit(r.sub.id)}>배송지 변경</button>)}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {paused.length > 0 && (
        <section className="section">
          <div className="sectionHead"><h2>쉬는 중인 구독</h2></div>
          <div className="subList">{paused.map((s) => (
            <Link key={s.id} href={`/subscriptions/${s.id}`} className="card subCard sumHead">
              <div className="sumPhoto tone-green"><Photo k={s.product_id} emoji="" alt="" className="cover" sizes="64px" /></div>
              <div style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: "block" }}>{s.product_name}</b><span className="caption">{kDate(s.next_ship)} 배송부터 재개</span></div>
            </Link>
          ))}</div>
        </section>
      )}
    </main>
  );
}

function AddressPanel({ sub, addrs, open, onCancel, onDone }: { sub: Sub; addrs: Address[]; open: boolean; onCancel: () => void; onDone: (m: string) => void }) {
  const [id, setId] = useState(addrs[0]?.id ?? "");
  const [scope, setScope] = useState<"once" | "always">(open ? "once" : "always");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save() {
    if (!id) return setErr("배송지를 골라 주세요.");
    setBusy(true); const r = await changeSubAddress(sub.id, id, scope); setBusy(false);
    if (r.error) return setErr(r.error);
    const label = addrs.find((a) => a.id === id)?.label;
    onDone(scope === "once" ? `${kDate(sub.next_ship, false)} 회차만 '${label}' 주소로 보내요` : open ? `앞으로 '${label}' 주소로 보내요` : `다음 회차부터 '${label}' 주소로 보내요`);
  }
  if (addrs.length === 0) return (
    <div className="panel card" style={{ marginTop: 10 }}><p className="caption">등록된 배송지가 없어요.</p>
      <Link href="/my/address?back=%2Fdeliveries" className="btn btnPrimary" style={{ marginTop: 8 }}>배송지 등록</Link></div>
  );
  return (
    <div className="panel card" style={{ marginTop: 10 }}>
      <div role="radiogroup" aria-label="배송지" style={{ display: "grid", gap: 6 }}>
        {addrs.map((a) => (
          <button key={a.id} role="radio" aria-checked={id === a.id} className="option" onClick={() => setId(a.id)}>
            <span className="radioDot" aria-hidden /><span style={{ minWidth: 0 }}><b>{a.label}</b> <span className="caption">{a.recipient}</span>
              <span className="caption ellipsis" style={{ display: "block" }}>{a.addr1} {a.addr2}</span></span>
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label="적용 범위" className="chips" style={{ marginTop: 10 }}>
        <button role="radio" aria-checked={scope === "once"} className="chip" disabled={!open} onClick={() => setScope("once")}>이번 회차만</button>
        <button role="radio" aria-checked={scope === "always"} className="chip" onClick={() => setScope("always")}>앞으로 계속</button>
      </div>
      {!open && <p className="caption warnText">이번 {kDate(sub.next_ship, false)} 회차는 이미 준비 중이라 기존 주소로 나가고, 다음 회차부터 바뀌어요.</p>}
      {err && <p className="errText" role="alert">{err}</p>}
      <div className="btnRow" style={{ marginTop: 10 }}>
        <button className="btn btnSecondary" onClick={onCancel}>닫기</button>
        <button className="btn btnPrimary" disabled={busy} onClick={save}>{busy ? "저장 중…" : "변경하기"}</button>
      </div>
    </div>
  );
}
