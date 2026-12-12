"use client";
import { tabKeys } from "@/lib/a11y";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CYCLE_LABEL, won, type Cycle } from "@/lib/catalog";
import { useUser } from "@/lib/useUser";
import { addDays, kDate, kstToday } from "@/lib/subscription";
import {
  type AdminInquiry, type AdminOrder, type AdminProduct, type AdminReview, type AdminSub, type ShipRow, type Stats,
  answerInquiry, hideReview, featureReview, isAdmin, loadAdminInquiries, loadAdminOrders, loadAdminProducts, loadAdminReviews, loadAdminSubs,
  loadShipList, loadStats, markShipped, markDelayed, saveProduct, shipCsv, type Codes, loadCodes,
} from "@/lib/admin";
import CodesPanel from "./Codes";
import ImagePick from "./ImagePick";
import { photoOf } from "@/components/Photo";

type Tab = "ship" | "products" | "codes" | "subs" | "orders" | "inquiries" | "reviews";
const TABS: [Tab, string][] = [["ship", "출고"], ["products", "상품·재고"], ["codes", "기준정보"], ["subs", "구독"], ["orders", "주문"], ["inquiries", "문의"], ["reviews", "리뷰"]];
const day = (s: string) => s.slice(0, 10).replace(/-/g, ".");
const STATUS: Record<string, string> = { active: "구독 중", paused: "일시정지", canceled: "해지", paid: "결제 완료" };

export default function Admin() {
  const user = useUser();
  const [ok, setOk] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("ship");
  const [stats, setStats] = useState<Stats | null>(null);
  const refreshStats = useCallback(() => { loadStats().then(setStats); }, []);
  const [codes, setCodes] = useState<Codes>({ regions: [], categories: [], producers: [] });
  const reloadCodes = useCallback(async () => setCodes(await loadCodes()), []);
  useEffect(() => { if (ok) reloadCodes(); }, [ok, reloadCodes]);
  useEffect(() => { if (user) isAdmin().then((v) => { setOk(v); if (v) refreshStats(); }); else if (user === null) setOk(false); }, [user, refreshStats]);

  if (user === undefined || (user && ok === null)) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 300 }} /></main>;
  if (!user || !ok) return (
    <main id="main" tabIndex={-1} className="page"><section className="card soon section">
      <h1 className="soonTitle">운영자만 볼 수 있는 화면이에요</h1>
      <p className="caption" style={{ marginTop: 6 }}>운영자 계정(mujuk73@gmail.com)으로 로그인해 주세요.</p>
      <Link href={user ? "/my" : "/login?next=/admin"} className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>{user ? "마이로" : "로그인"}</Link>
    </section></main>
  );

  return (
    <main id="main" tabIndex={-1} className="page adminPage">
      <h1 className="title">운영자 화면</h1>
      {stats && (
        <div className="statGrid section">
          <button className="card stat" onClick={() => setTab("ship")}><span className="caption">오늘 출고</span><b className="num">{stats.today_ship}</b><span className="caption">내일 {stats.tomorrow_ship}</span></button>
          <button className="card stat" onClick={() => setTab("subs")}><span className="caption">구독 중</span><b className="num">{stats.active_subs}</b><span className="caption">일시정지 {stats.paused_subs}</span></button>
          <button className="card stat" onClick={() => setTab("inquiries")}><span className="caption">답변 대기</span><b className={`num${stats.open_inquiries ? " warnNum" : ""}`}>{stats.open_inquiries}</b><span className="caption">문의</span></button>
          <button className="card stat" onClick={() => setTab("products")}><span className="caption">재고 10개 미만</span><b className={`num${stats.low_stock ? " warnNum" : ""}`}>{stats.low_stock}</b><span className="caption">최근 7일 주문 {stats.orders_7d}</span></button>
        </div>
      )}
      <div role="tablist" className="adminTabs section" aria-label="운영자 메뉴" onKeyDown={tabKeys}>
        {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      <div role="tabpanel" className="section">
        {tab === "ship" && <Ships onChange={refreshStats} />}
        {tab === "products" && <Products codes={codes} onChange={refreshStats} />}
        {tab === "codes" && <CodesPanel codes={codes} reload={reloadCodes} />}
        {tab === "subs" && <Subs />}
        {tab === "orders" && <Orders />}
        {tab === "inquiries" && <Inquiries onChange={refreshStats} />}
        {tab === "reviews" && <Reviews />}
      </div>
    </main>
  );
}

function Ships({ onChange }: { onChange: () => void }) {
  const today = useMemo(() => kstToday(), []);
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState<ShipRow[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [delayFor, setDelayFor] = useState("");
  const [reason, setReason] = useState("");
  const load = useCallback(async () => { setRows(null); const r = await loadShipList(date); setRows(r.list); setErr(r.error); }, [date]);
  useEffect(() => { load(); }, [load]);
  async function mark(r: ShipRow) {
    setBusy(r.ref_id); const e = await markShipped(r, date); setBusy("");
    if (e) return setErr(e);
    load(); onChange();
  }
  async function delay(r: ShipRow, text: string) {
    setBusy(r.ref_id); const e = await markDelayed(r, date, text); setBusy("");
    if (e) return setErr(e);
    setDelayFor(""); load();
  }
  function download() {
    const blob = new Blob([shipCsv(rows ?? [], date)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `산지한입-출고-${date}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }
  const done = rows?.filter((r) => r.shipped_at).length ?? 0;
  return (
    <>
      <div className="rowBetween dateNav">
        <button className="iconBtn" aria-label="전날" onClick={() => setDate(addDays(date, -1))}>‹</button>
        <div style={{ textAlign: "center" }}><b>{kDate(date)}</b>{date === today && <span className="pill pillGreen" style={{ marginLeft: 6 }}>오늘</span>}
          <span className="caption" style={{ display: "block" }}>{rows ? `${rows.length}건 · 완료 ${done}` : "불러오는 중"}</span></div>
        <button className="iconBtn" aria-label="다음날" onClick={() => setDate(addDays(date, 1))}>›</button>
      </div>
      <div className="btnRow" style={{ margin: "8px 0 12px" }}>
        <input type="date" className="input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="출고일 선택" />
        <button className="btn btnSecondary" disabled={!rows?.length} onClick={download}>엑셀(CSV) 받기</button>
      </div>
      {err && <p className="errText" role="alert">{err}</p>}
      {rows === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 120 }} /> : rows.length === 0 ? <div className="card empty"><b>이 날 출고할 건이 없어요</b></div> : (
        <ul className="postList">{rows.map((r) => (
          <li key={r.kind + r.ref_id} className={`card post${r.shipped_at ? " subOff" : ""}`}>
            <div className="rowBetween"><span><span className={`pill ${r.kind === "sub" ? "pillGreen" : ""}`}>{r.kind === "sub" ? "정기구독" : "1회 구매"}</span> <b className="num">{r.code}</b></span>
              {r.shipped_at ? <span className="pill">출고 완료</span> : r.hold ? <span className="pill pillWarn">{r.hold} · 출고 보류</span> : (
                <button className="btn btnPrimary btnSm" disabled={busy === r.ref_id || date > today} onClick={() => mark(r)}>{date > today ? "출고일에 표시" : busy === r.ref_id ? "처리 중…" : "출고 완료"}</button>
              )}</div>
            <b style={{ display: "block", marginTop: 6 }}>{r.product}{r.qty ? ` × ${r.qty}` : ""}</b>
            <span className="caption" style={{ display: "block" }}>{r.recipient} · <span className="num">{r.phone}</span></span>
            <span className="caption" style={{ display: "block" }}>{r.address}{r.memo ? ` · ${r.memo}` : ""}</span>
            {r.hold && <p className="caption warnText">손님이 결제수단을 바꿔 다시 결제하면 출고할 수 있어요. 결제 실패 알림은 이미 보냈어요.</p>}
            {r.delay_reason && <p className="caption warnText ellipsis">지연 안내: {r.delay_reason}</p>}
            {!r.shipped_at && !r.hold && (delayFor === r.ref_id ? (
              <div className="btnRow" style={{ marginTop: 8 }}>
                <input className="input" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="예: 태풍으로 하루 늦게 출고돼요" aria-label="지연 사유" />
                <button className="btn btnSecondary btnSm" onClick={() => setDelayFor("")}>닫기</button>
                <button className="btn btnPrimary btnSm" disabled={busy === r.ref_id || reason.trim().length < 2} onClick={() => delay(r, reason)}>알리기</button>
              </div>
            ) : (
              <div style={{ marginTop: 6 }}>
                <button className="linkBtn" onClick={() => { setDelayFor(r.ref_id); setReason(r.delay_reason ?? ""); }}>{r.delay_reason ? "지연 사유 고치기" : "지연 알리기"}</button>
                {r.delay_reason && <button className="linkBtn" style={{ marginLeft: 12 }} disabled={busy === r.ref_id} onClick={() => delay(r, "")}>지연 표시 지우기</button>}
              </div>
            ))}
          </li>
        ))}</ul>
      )}
      <p className="caption" style={{ marginTop: 10 }}>&lsquo;출고 완료&rsquo;를 누르면 고객 알림함에 출고 소식이 가요. 늦어지면 &lsquo;지연 알리기&rsquo;로 사유를 보내 주세요.</p>
    </>
  );
}

const EMPTY: Partial<AdminProduct> = { id: "", name: "", weight: "", price: 0, shipping_fee: 0, stock: 0, cycles: ["biweekly"], summary: "", storage: "", free_shipping_note: "", active: false, popular: false };
function Products({ codes, onChange }: { codes: Codes; onChange: () => void }) {
  const { regions, categories, producers } = codes;
  const [list, setList] = useState<AdminProduct[] | null>(null);
  const [edit, setEdit] = useState<Partial<AdminProduct> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const load = useCallback(async () => setList(await loadAdminProducts()), []);
  useEffect(() => { load(); }, [load]);
  async function save(p: Partial<AdminProduct>) {
    setBusy(true); setErr(""); const e = await saveProduct(p); setBusy(false);
    if (e) return setErr(e);
    setEdit(null); setToast(`'${p.name}' 저장했어요`); load(); onChange();
  }
  async function quick(p: AdminProduct, patch: Partial<AdminProduct>) {
    const e = await saveProduct({ ...p, ...patch }); if (e) setErr(e); else { load(); onChange(); }
  }
  const set = (k: keyof AdminProduct, v: unknown) => setEdit((x) => ({ ...x, [k]: v }));
  return (
    <>
      <div className="rowBetween" style={{ marginBottom: 10 }}>
        <span className="caption">{list ? `${list.length}개 상품 · 판매 중 ${list.filter((p) => p.active).length}` : ""}</span>
        <button className="btn btnSecondary btnSm" onClick={() => { setEdit({ ...EMPTY, region_id: regions[0]?.id, category_id: categories[0]?.id, producer_id: producers.find((x) => x.region_id === regions[0]?.id)?.id ?? "" }); setIsNew(true); }}>+ 새 상품</button>
      </div>
      <div aria-live="polite">{toast && <p className="okText">{toast}</p>}</div>
      {err && !edit && <p className="errText" role="alert">{err}</p>}
      {edit && (
        <div className="card panel" style={{ marginBottom: 12 }}>
          <b>{isNew ? "새 상품 (상품 번호는 자동으로 만들어져요 · 처음엔 판매 꺼짐)" : `${edit.name} 수정`}</b>
          <div className="formGrid" style={{ marginTop: 10 }}>
            <label>이름<input className="input" value={edit.name} onChange={(e) => set("name", e.target.value)} /></label>
            <label>구성(중량)<input className="input" value={edit.weight} onChange={(e) => set("weight", e.target.value)} placeholder="예: 3kg 가정용" /></label>
            <label>가격(원)<input className="input num" inputMode="numeric" value={edit.price} onChange={(e) => set("price", Number(e.target.value.replace(/\D/g, "")))} /></label>
            <label>구독 배송비(원)<input className="input num" inputMode="numeric" value={edit.shipping_fee} onChange={(e) => set("shipping_fee", Number(e.target.value.replace(/\D/g, "")))} /></label>
            <label>재고<input className="input num" inputMode="numeric" value={edit.stock} onChange={(e) => set("stock", Number(e.target.value.replace(/\D/g, "")))} /></label>
            {isNew && <>
              <label>지역<select className="input" value={edit.region_id} onChange={(e) => { const rid = e.target.value; setEdit((x) => ({ ...x, region_id: rid, producer_id: producers.find((p) => p.region_id === rid)?.id ?? "" })); }}>{regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
              <label>분류<select className="input" value={edit.category_id} onChange={(e) => set("category_id", e.target.value)}>{categories.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
              <label>생산자<select className="input" value={edit.producer_id} onChange={(e) => set("producer_id", e.target.value)}>
                {producers.filter((r) => r.region_id === edit.region_id).length === 0 && <option value="">이 지역 생산자 없음 · 기준정보에서 추가</option>}
                {producers.filter((r) => r.region_id === edit.region_id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            </>}
          </div>
          <span className="caption" style={{ display: "block", marginTop: 10 }}>상품 사진</span>
          <ImagePick folder="products" k={edit.id || edit.region_id || "new"} value={edit.image_url} fallback={edit.id ? photoOf(edit.id) : undefined} onChange={(u) => set("image_url", u)} />
          <span className="caption" style={{ display: "block", marginTop: 10 }}>배송 주기</span>
          <div className="chips">{(["weekly", "biweekly", "monthly"] as Cycle[]).map((c) => (
            <button key={c} role="checkbox" aria-checked={edit.cycles?.includes(c)} className="chip"
              onClick={() => set("cycles", edit.cycles?.includes(c) ? edit.cycles.filter((x) => x !== c) : [...(edit.cycles ?? []), c])}>{CYCLE_LABEL[c]}</button>
          ))}</div>
          <label className="formFull">한 줄 소개<input className="input" value={edit.summary} onChange={(e) => set("summary", e.target.value)} /></label>
          <label className="formFull">보관 방법<input className="input" value={edit.storage} onChange={(e) => set("storage", e.target.value)} /></label>
          <label className="formFull">배송비 안내<input className="input" value={edit.free_shipping_note ?? ""} onChange={(e) => set("free_shipping_note", e.target.value)} /></label>
          <label className="agreeSingle" style={{ padding: "10px 0 0" }}><input type="checkbox" checked={!!edit.active} onChange={(e) => set("active", e.target.checked)} /><span>판매 중 (끄면 손님 화면에서 숨겨져요)</span></label>
          <label className="agreeSingle" style={{ padding: "6px 0 0" }}><input type="checkbox" checked={!!edit.popular} onChange={(e) => set("popular", e.target.checked)} /><span>인기 표시</span></label>
          {err && <p className="errText" role="alert">{err}</p>}
          <div className="btnRow" style={{ marginTop: 10 }}>
            <button className="btn btnSecondary" onClick={() => { setEdit(null); setErr(""); }}>닫기</button>
            <button className="btn btnPrimary" disabled={busy} onClick={() => save(edit)}>{busy ? "저장 중…" : "저장"}</button>
          </div>
        </div>
      )}
      {list === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 160 }} /> : (
        <ul className="postList">{list.map((p) => (
          <li key={p.id} className={`card post${p.active ? "" : " subOff"}`}>
            <div className="rowBetween"><b className="ellipsis">{p.name}</b><span className={`pill ${p.active ? "pillGreen" : ""}`}>{p.active ? "판매 중" : "판매 꺼짐"}</span></div>
            <span className="caption" style={{ display: "block" }}>{won(p.price)} · {p.weight} · {(p.cycles as Cycle[]).map((c) => CYCLE_LABEL[c]).join("·")}</span>
            <div className="rowBetween" style={{ marginTop: 8 }}>
              <div className="qty qtySm" aria-label={`${p.name} 재고`}>
                <button className="iconBtn" aria-label="재고 1 줄이기" disabled={p.stock <= 0} onClick={() => quick(p, { stock: p.stock - 1 })}>−</button>
                <b className={`num${p.stock < 10 ? " warnNum" : ""}`}>{p.stock}</b>
                <button className="iconBtn" aria-label="재고 1 늘리기" onClick={() => quick(p, { stock: p.stock + 1 })}>+</button>
              </div>
              <div className="btnRow">
                <button className="btn btnSecondary btnSm" onClick={() => quick(p, { active: !p.active })}>{p.active ? "판매 끄기" : "판매 켜기"}</button>
                <button className="btn btnSecondary btnSm" onClick={() => { setEdit(p); setIsNew(false); setErr(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}>수정</button>
              </div>
            </div>
          </li>
        ))}</ul>
      )}
      <p className="caption" style={{ marginTop: 10 }}>저장하면 손님 화면에 바로 반영돼요.</p>
    </>
  );
}

function Subs() {
  const [list, setList] = useState<AdminSub[] | null>(null);
  const [f, setF] = useState("active");
  useEffect(() => { loadAdminSubs().then(setList); }, []);
  const shown = (list ?? []).filter((s) => f === "all" || s.status === f);
  return (
    <>
      <div className="chips" style={{ marginBottom: 10 }}>{[["active", "구독 중"], ["paused", "일시정지"], ["canceled", "해지"], ["all", "전체"]].map(([k, l]) => (
        <button key={k} role="radio" aria-checked={f === k} className="chip" onClick={() => setF(k)}>{l} {list ? `(${(k === "all" ? list : list.filter((s) => s.status === k)).length})` : ""}</button>
      ))}</div>
      {list === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 120 }} /> : shown.length === 0 ? <div className="card empty"><b>해당하는 구독이 없어요</b></div> : (
        <ul className="postList">{shown.map((s) => (
          <li key={s.id} className="card post">
            <div className="rowBetween"><b className="num">{s.code}</b><span className={`pill ${s.status === "active" ? "pillGreen" : ""}`}>{s.cancel_at ? "해지 예정" : STATUS[s.status]}</span></div>
            <b style={{ display: "block", marginTop: 4 }}>{s.product_name} × {s.qty}</b>
            <span className="caption" style={{ display: "block" }}>{CYCLE_LABEL[s.cycle as Cycle]} · {won(s.amount)}/회 · {s.address?.recipient} · 신청 {day(s.created_at)}</span>
            {s.status !== "canceled" && <span className="caption">다음 출고 {kDate(s.next_ship)}</span>}
          </li>
        ))}</ul>
      )}
    </>
  );
}

function Orders() {
  const [list, setList] = useState<AdminOrder[] | null>(null);
  useEffect(() => { loadAdminOrders().then(setList); }, []);
  return list === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 120 }} /> : list.length === 0 ? <div className="card empty"><b>주문이 없어요</b></div> : (
    <ul className="postList">{list.map((o) => (
      <li key={o.id} className={`card post${o.status === "canceled" ? " subOff" : ""}`}>
        <div className="rowBetween"><b className="num">{o.code}</b><span className={`pill ${o.status === "paid" ? "pillGreen" : ""}`}>{o.status === "paid" ? "결제 완료" : "취소"}</span></div>
        <span style={{ display: "block", marginTop: 4 }}>{o.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</span>
        <span className="caption">{won(o.amount)} · {o.address?.recipient} · 출고 {kDate(o.ship_date)} · 주문 {day(o.created_at)}</span>
      </li>
    ))}</ul>
  );
}

function Inquiries({ onChange }: { onChange: () => void }) {
  const [list, setList] = useState<AdminInquiry[] | null>(null);
  const [open, setOpen] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setList(await loadAdminInquiries()), []);
  useEffect(() => { load(); }, [load]);
  async function send(id: string) {
    setBusy(true); const e = await answerInquiry(id, text); setBusy(false);
    if (e) return setErr(e);
    setOpen(""); setText(""); load(); onChange();
  }
  return list === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 120 }} /> : list.length === 0 ? <div className="card empty"><b>문의가 없어요</b></div> : (
    <ul className="postList">{list.map((q) => (
      <li key={q.id} className="card post">
        <div className="rowBetween">
          <span>{q.answer ? <span className="pill pillGreen">답변 완료</span> : <span className="pill pillWarn">답변 대기</span>} <span className="pill">{q.kind === "product" ? "상품" : `1:1 · ${q.category}`}</span>{q.is_secret && q.kind === "product" && <span className="pill">비밀글</span>}</span>
          <span className="caption num">{q.author_name} · {day(q.created_at)}</span>
        </div>
        <b style={{ display: "block", marginTop: 6 }}>{q.title}</b>
        <p className="postBody">{q.body}</p>
        {q.product_id && <Link href={`/products/${q.product_id}`} className="caption">상품 보기</Link>}
        {q.answer && open !== q.id && <div className="answerBox"><b>내 답변</b><p>{q.answer}</p></div>}
        {open === q.id ? (
          <div style={{ marginTop: 8 }}>
            <textarea className="input textarea" rows={4} value={text} onChange={(e) => { setText(e.target.value); setErr(""); }} aria-label="답변" placeholder="답변을 적어 주세요" />
            {err && <p className="errText" role="alert">{err}</p>}
            <div className="btnRow" style={{ marginTop: 8 }}>
              <button className="btn btnSecondary" onClick={() => setOpen("")}>닫기</button>
              <button className="btn btnPrimary" disabled={busy} onClick={() => send(q.id)}>{busy ? "보내는 중…" : "답변 등록"}</button>
            </div>
          </div>
        ) : <button className="linkBtn shipEdit" onClick={() => { setOpen(q.id); setText(q.answer ?? ""); setErr(""); }}>{q.answer ? "답변 고치기" : "답변하기"}</button>}
      </li>
    ))}</ul>
  );
}

function Reviews() {
  const [list, setList] = useState<AdminReview[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [only, setOnly] = useState(false);
  const load = useCallback(async () => setList(await loadAdminReviews()), []);
  useEffect(() => { load(); }, [load]);
  async function act(id: string, f: () => Promise<string>) {
    setBusy(id); setErr(""); const e = await f(); setBusy("");
    if (e) setErr(e); else load();
  }
  if (list === null) return <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 120 }} />;
  const featured = list.filter((r) => r.featured).length;
  const shown = (only ? list.filter((r) => r.featured) : list).slice().sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
  return (
    <>
      <div className="rowBetween" style={{ marginBottom: 10 }}>
        <span className="caption">홈 &lsquo;구독자 후기&rsquo;에 건 후기 <b className="num">{featured}</b>/6 · 안 걸면 별점 4 이상 최근 후기 3개가 보여요</span>
        <button className="chip" aria-pressed={only} onClick={() => setOnly(!only)}>홈에 건 것만</button>
      </div>
      {err && <p className="errText" role="alert">{err}</p>}
      {shown.length === 0 ? <div className="card empty"><b>{only ? "홈에 건 후기가 없어요" : "리뷰가 없어요"}</b>{!only && "손님이 상품 화면 '후기' 탭에서 쓴 후기가 여기에 모여요."}</div> : (
        <ul className="postList">{shown.map((r) => (
          <li key={r.id} className={`card post${r.hidden ? " subOff" : ""}`}>
            <div className="rowBetween"><span><span className="stars" role="img" aria-label={`별점 ${r.rating}점`}>{"★★★★★".slice(0, r.rating)}</span> <b>{r.author_name}</b>{r.featured && <span className="pill pillGreen">홈에 걸림</span>}</span><span className="caption num">{day(r.created_at)}</span></div>
            <p className="postBody">{r.body}</p>
            <div className="rowBetween" style={{ marginTop: 6 }}>
              <Link href={`/products/${r.product_id}`} className="caption">상품 보기</Link>
              <span className="btnRow" style={{ gap: 6 }}>
                {!r.hidden && <button className={`btn btnSm ${r.featured ? "btnSecondary" : "btnPrimary"}`} disabled={busy === r.id} onClick={() => act(r.id, () => featureReview(r.id, !r.featured))}>{r.featured ? "홈에서 내리기" : "홈에 걸기"}</button>}
                <button className="btn btnSecondary btnSm" disabled={busy === r.id} onClick={() => act(r.id, () => hideReview(r.id, !r.hidden))}>{r.hidden ? "다시 보이기" : "숨기기"}</button>
              </span>
            </div>
          </li>
        ))}</ul>
      )}
    </>
  );
}
