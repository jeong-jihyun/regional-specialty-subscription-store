"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CYCLE_LABEL, won, type Cycle } from "@/lib/catalog";
import { useUser } from "@/lib/useUser";
import {
  CANCEL_REASONS, CUTOFF_DAYS, MAX_QTY, PAUSE_WEEKS, PAY_LABEL, type Sub,
  addDays, canChange, chargeDate, changeDeadline, kDate, kstToday, shipDates, statusOf,
} from "@/lib/subscription";
import { type ManageArgs, type SubEvent, loadEvents, loadMySubs, manageSub, retryPayment } from "@/lib/subsApi";
import type { PayMethod } from "@/lib/subscription";
import Icon from "@/components/Icon";
import Photo from "@/components/Photo";

export type ProductLite = { id: string; name: string; weight: string; price: number; shippingFee: number; cycles: Cycle[] };
type Panel = "" | "change" | "pause" | "cancel";

const EVENT: Record<string, (d: SubEvent["detail"]) => string> = {
  created: (d) => `구독 신청 · 첫 배송 ${kDate(String(d.first_ship), false)}`,
  change: (d) => `${CYCLE_LABEL[d.cycle as Cycle]} · ${d.qty}개로 변경`,
  change_scheduled: (d) => `${kDate(String(d.from), false)} 출고분부터 ${CYCLE_LABEL[d.cycle as Cycle]} · ${d.qty}개로 변경 예약`,
  skip: (d) => `${kDate(String(d.skipped), false)} 회차 건너뜀`,
  pause: (d) => `${d.weeks}주 일시정지 · ${kDate(String(d.resume_ship), false)} 배송부터 재개`,
  resume: (d) => d.auto ? "일시정지 기간이 끝나 자동 재개" : `재개 · ${kDate(String(d.next), false)} 배송부터`,
  cancel: (d) => `해지 (${d.reason})`,
  address: (d) => d.scope === "once" ? `${kDate(String(d.ship), false)} 회차만 배송지 '${d.label}' 주소로 변경` : `배송지를 '${d.label}' 주소로 변경`,
  pay_failed: (d) => `${kDate(String(d.ship), false)} 회차 결제 실패 · 출고 보류`,
  pay_retry: (d) => `${kDate(String(d.ship), false)} 회차 다시 결제 완료 (${PAY_LABEL[d.method as PayMethod]})`,
  cancel_scheduled: (d) => `${kDate(String(d.last_ship), false)} 배송 후 해지 예정 (${d.reason})`,
};

export default function Manage({ id, products }: { id: string; products: Record<string, ProductLite> }) {
  const user = useUser();
  const today = useMemo(() => kstToday(), []);
  const [s, setS] = useState<Sub | null | undefined>(undefined);
  const [events, setEvents] = useState<SubEvent[]>([]);
  const [loadErr, setLoadErr] = useState("");
  const [panel, setPanel] = useState<Panel>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    const { list, error } = await loadMySubs();
    setLoadErr(error); setS(list.find((x) => x.id === id) ?? null);
    setEvents(await loadEvents(id));
  }, [id]);
  useEffect(() => { if (user) load(); }, [user, load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);

  async function run(a: ManageArgs, done: string) {
    setBusy(true); setErr("");
    const r = await manageSub(id, a);
    setBusy(false);
    if (r.error) { setErr(r.error); return false; }
    setPanel(""); setToast(done); await load(); window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  }

  if (user === undefined || (user && s === undefined)) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 320 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page">
      <section className="card soon section">
        <h1 className="soonTitle">로그인이 필요해요</h1>
        <Link href={`/login?next=/subscriptions/${id}`} className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인</Link>
      </section>
    </main>
  );
  if (!s) return (
    <main id="main" tabIndex={-1} className="page">
      <div className="card empty section"><b>구독을 찾을 수 없어요</b>{loadErr || "해지됐거나 다른 계정의 구독일 수 있어요."}
        <div style={{ marginTop: 14 }}><Link href="/subscriptions" className="btn btnPrimary">나의 구독</Link></div></div>
    </main>
  );

  const p = products[s.product_id];
  const st = statusOf(s);
  const open = canChange(s.next_ship, today);
  const live = s.status !== "canceled";
  const active = s.status === "active" && !s.cancel_at;
  const anchor = s.anchor_day ?? Number(s.first_ship.slice(8));
  const upcoming = s.status === "canceled" ? [] : s.cancel_at ? [s.next_ship] : shipDates(s.next_ship, s.cycle, 4, anchor);
  const pendingFrom = s.pending_from;

  return (
    <main id="main" tabIndex={-1} className="page">
      <Link href="/subscriptions" className="btn btnGhost backLink"><Icon name="back" size={18} />나의 구독</Link>
      <div className="manageHead">
        <div className="sumPhoto tone-green"><Photo k={s.product_id} emoji="" alt="" className="cover" sizes="64px" /></div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 className="title ellipsis" style={{ fontSize: 20 }}>{s.product_name}</h1>
          <p className="caption">{CYCLE_LABEL[s.cycle]} · {s.qty}개 · {won(s.amount)}/회 · <span className="num">{s.code}</span></p>
        </div>
        <span className={`pill ${st.tone}`}>{st.label}</span>
      </div>

      <div aria-live="polite">{toast && <p className="toastBar"><Icon name="check" size={16} />{toast}</p>}</div>

      {live && s.pay_failed_for && s.pay_failed_for >= today && (
        <RetryCard s={s} onDone={async () => { setToast(`${kDate(s.pay_failed_for!, false)} 회차를 결제했어요. 그대로 보내 드려요`); await load(); }} />
      )}

      {live && (s.status === "paused" || s.cancel_at || pendingFrom) && (
        <div className="card noticeCard section">
          {s.status === "paused" && <p><b>일시정지 중</b> · {kDate(s.next_ship)} 배송부터 자동으로 다시 시작해요.</p>}
          {s.cancel_at && <p><b>해지 예정</b> · {kDate(s.cancel_at)} 배송은 이미 준비 중이라 받으시고, 그 뒤로는 결제·배송되지 않아요.</p>}
          {pendingFrom && <p><b>변경 예약</b> · {kDate(pendingFrom)} 출고분부터 {CYCLE_LABEL[s.pending_cycle ?? s.cycle]} · {s.pending_qty ?? s.qty}개로 바뀌어요.</p>}
        </div>
      )}

      <div className="subGrid section">
        <div className="subMain">
          {live && (
            <section aria-labelledby="up-title">
              <div className="sectionHead"><h2 id="up-title">{s.status === "paused" ? "재개 후 배송" : "다가오는 배송"}</h2><span>결제는 출고 2일 전</span></div>
              <ol className="card timeline">
                {upcoming.map((d, i) => (
                  <li key={d}>
                    <span className={`dot${i === 0 ? " on" : ""}`} aria-hidden />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <b>{kDate(d)} 출고</b>
                      <span className="caption" style={{ display: "block" }}>
                        결제 {kDate(chargeDate(d), false)}{i === 0 && s.status === "active" ? (open ? ` · 변경 마감 ${kDate(changeDeadline(d), false)}` : " · 준비 중(변경 마감 지남)") : ""}
                        {pendingFrom && d >= pendingFrom ? " · 변경 적용" : ""}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {live && !s.cancel_at && (
            <section className="section" aria-label="구독 관리">
              <div className="actionGrid">
                {active && (
                  <button className="card actionBtn" disabled={!open || busy}
                    onClick={() => run({ action: "skip" }, `${kDate(s.next_ship, false)} 회차를 건너뛰었어요`)}>
                    <b>다음 회차 건너뛰기</b><span className="caption">{open ? `${kDate(s.next_ship, false)} 배송을 쉬어요` : `마감 지남 · ${kDate(addDays(s.next_ship, 1), false)}부터 가능`}</span>
                  </button>
                )}
                <button className="card actionBtn" aria-expanded={panel === "change"} onClick={() => { setErr(""); setPanel(panel === "change" ? "" : "change"); }}>
                  <b>주기·수량 변경</b><span className="caption">{open || s.status === "paused" ? "다음 회차부터 적용" : "다음다음 회차부터 적용"}</span>
                </button>
                {s.status === "active" ? (
                  <button className="card actionBtn" aria-expanded={panel === "pause"} disabled={!open} onClick={() => { setErr(""); setPanel(panel === "pause" ? "" : "pause"); }}>
                    <b>일시정지</b><span className="caption">{open ? "2·4·8주 쉬어 가기" : "이번 회차 출고 후 가능"}</span>
                  </button>
                ) : (
                  <button className="card actionBtn" disabled={busy} onClick={() => run({ action: "resume" }, "구독을 다시 시작했어요")}>
                    <b>지금 재개</b><span className="caption">가장 빠른 배송일부터</span>
                  </button>
                )}
              </div>

              {panel === "change" && p && <ChangePanel s={s} p={p} late={!open && s.status === "active"} busy={busy} onCancel={() => setPanel("")}
                onSave={(cycle, qty) => run({ action: "change", cycle, qty }, open || s.status === "paused" ? "변경했어요" : "다음다음 회차부터 바뀌도록 예약했어요")} />}
              {panel === "pause" && <PausePanel s={s} busy={busy} onCancel={() => setPanel("")}
                onSave={(weeks) => run({ action: "pause", weeks }, `${weeks}주 동안 쉬어 가요`)} />}
              {panel === "cancel" && <CancelPanel s={s} open={open} busy={busy} onCancel={() => setPanel("")}
                onSkip={active && open ? () => run({ action: "skip" }, `${kDate(s.next_ship, false)} 회차를 건너뛰었어요`) : undefined}
                onPause={s.status === "active" && open ? () => run({ action: "pause", weeks: 4 }, "4주 동안 쉬어 가요") : undefined}
                onConfirm={(reason) => run({ action: "cancel", reason }, open || s.status === "paused" ? "구독을 해지했어요" : "이번 회차 배송 후 해지돼요")} />}

              {err && <p className="errText" role="alert">{err}</p>}
              {panel !== "cancel" && <button className="linkBtn cancelLink" onClick={() => { setErr(""); setPanel("cancel"); }}>구독 해지</button>}
              <p className="caption" style={{ marginTop: 8 }}>변경·건너뛰기·일시정지는 출고 {CUTOFF_DAYS}일 전까지 할 수 있어요. 모든 결제는 예시(모의)예요.</p>
            </section>
          )}
          {err && s.cancel_at && <p className="errText" role="alert">{err}</p>}
        </div>

        <aside className="subAside">
          <section className="card infoList" aria-label="구독 정보">
            <div><span>배송지</span><b className="ellipsis">{s.address?.label} · {s.address?.recipient}</b></div>
            <div><span>결제수단</span><b>{PAY_LABEL[s.pay_method]} (모의){s.pay_test_fail ? " · 실패 시험" : ""}</b></div>
            <div><span>첫 배송</span><b>{kDate(s.first_ship)}</b></div>
            {s.canceled_at && <div><span>해지일</span><b>{kDate(s.canceled_at.slice(0, 10))}</b></div>}
          </section>
          {events.length > 0 && (
            <section className="card historyCard section" aria-label="변경 이력">
              <b>변경 이력</b>
              <ul>{events.map((e) => <li key={e.id}><span className="caption num">{e.created_at.slice(5, 10).replace("-", ".")}</span>{EVENT[e.kind]?.(e.detail) ?? e.kind}</li>)}</ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}

function ChangePanel({ s, p, late, busy, onSave, onCancel }: { s: Sub; p: ProductLite; late: boolean; busy: boolean; onSave: (c: Cycle, q: number) => void; onCancel: () => void }) {
  const [cycle, setCycle] = useState<Cycle>(s.pending_cycle ?? s.cycle);
  const [qty, setQty] = useState(s.pending_qty ?? s.qty);
  const same = cycle === s.cycle && qty === s.qty && !s.pending_from;
  return (
    <div className="card panel section">
      <b>주기·수량 변경</b>
      <div role="radiogroup" aria-label="배송 주기" className="chips" style={{ marginTop: 10 }}>
        {p.cycles.map((c) => <button key={c} role="radio" aria-checked={cycle === c} className="chip" onClick={() => setCycle(c)}>{CYCLE_LABEL[c]}</button>)}
      </div>
      <div className="qty card" style={{ marginTop: 10 }}>
        <button className="iconBtn" aria-label="수량 줄이기" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>−</button>
        <b className="num" aria-live="polite">{qty}</b>
        <button className="iconBtn" aria-label="수량 늘리기" disabled={qty >= MAX_QTY} onClick={() => setQty(qty + 1)}>+</button>
      </div>
      <p className="caption" style={{ marginTop: 8 }}>회차당 {won(s.unit_price * qty + s.shipping_fee)} · {p.weight} × {qty}</p>
      {late && <p className="caption warnText">이번 {kDate(s.next_ship, false)} 회차는 이미 준비 중이라 그대로 나가고, 그다음 회차부터 바뀌어요.</p>}
      <div className="btnRow" style={{ marginTop: 12 }}>
        <button className="btn btnSecondary" onClick={onCancel}>닫기</button>
        <button className="btn btnPrimary" disabled={busy || same} onClick={() => onSave(cycle, qty)}>{busy ? "저장 중…" : "변경 저장"}</button>
      </div>
    </div>
  );
}

function PausePanel({ s, busy, onSave, onCancel }: { s: Sub; busy: boolean; onSave: (w: number) => void; onCancel: () => void }) {
  const [weeks, setWeeks] = useState<number>(4);
  return (
    <div className="card panel section">
      <b>얼마나 쉬어 갈까요?</b>
      <div role="radiogroup" aria-label="쉬는 기간" className="chips" style={{ marginTop: 10 }}>
        {PAUSE_WEEKS.map((w) => <button key={w} role="radio" aria-checked={weeks === w} className="chip" onClick={() => setWeeks(w)}>{w}주</button>)}
      </div>
      <p className="caption" style={{ marginTop: 8 }}>{kDate(s.next_ship, false)}부터 {weeks}주 동안 결제·배송을 멈추고, 기간이 끝나면 자동으로 다시 시작해요. 그 전에 &lsquo;지금 재개&rsquo;도 할 수 있어요.</p>
      <div className="btnRow" style={{ marginTop: 12 }}>
        <button className="btn btnSecondary" onClick={onCancel}>닫기</button>
        <button className="btn btnPrimary" disabled={busy} onClick={() => onSave(weeks)}>{busy ? "처리 중…" : `${weeks}주 일시정지`}</button>
      </div>
    </div>
  );
}

function CancelPanel({ s, open, busy, onSkip, onPause, onConfirm, onCancel }: {
  s: Sub; open: boolean; busy: boolean; onSkip?: () => void; onPause?: () => void; onConfirm: (r: string) => void; onCancel: () => void;
}) {
  const [step, setStep] = useState<"offer" | "reason">(onSkip || onPause ? "offer" : "reason");
  const [reason, setReason] = useState("");
  const [etc, setEtc] = useState("");
  const final = reason === "기타" ? (etc.trim() ? `기타: ${etc.trim()}` : "") : reason;
  if (step === "offer") return (
    <div className="card panel section">
      <b>해지하기 전에, 잠깐 쉬어 가는 건 어때요?</b>
      <p className="caption" style={{ marginTop: 4 }}>해지하면 다시 신청해야 하지만, 건너뛰기·일시정지는 언제든 되돌릴 수 있어요.</p>
      <div className="actionGrid" style={{ marginTop: 10 }}>
        {onSkip && <button className="card actionBtn" disabled={busy} onClick={onSkip}><b>이번 회차만 건너뛰기</b><span className="caption">{kDate(s.next_ship, false)} 배송 쉬기</span></button>}
        {onPause && <button className="card actionBtn" disabled={busy} onClick={onPause}><b>4주 쉬어 가기</b><span className="caption">기간 후 자동 재개</span></button>}
      </div>
      <div className="btnRow" style={{ marginTop: 12 }}>
        <button className="btn btnSecondary" onClick={onCancel}>닫기</button>
        <button className="btn btnDanger" onClick={() => setStep("reason")}>그래도 해지할래요</button>
      </div>
    </div>
  );
  return (
    <div className="card panel section">
      <b>해지 사유를 알려 주세요</b>
      <div role="radiogroup" aria-label="해지 사유" style={{ display: "grid", gap: 6, marginTop: 10 }}>
        {CANCEL_REASONS.map((r) => (
          <button key={r} role="radio" aria-checked={reason === r} className="option" onClick={() => setReason(r)}><span className="radioDot" aria-hidden /><span>{r}</span></button>
        ))}
      </div>
      {reason === "기타" && <input className="input" style={{ marginTop: 8 }} maxLength={100} placeholder="사유를 적어 주세요" value={etc} onChange={(e) => setEtc(e.target.value)} aria-label="기타 사유" />}
      <p className="caption warnText">{open || s.status === "paused" ? "지금 해지하면 다음 결제·배송부터 모두 멈춰요." : `${kDate(s.next_ship, false)} 회차는 이미 준비 중이라 받으시고, 그 뒤로 해지돼요.`}</p>
      <div className="btnRow" style={{ marginTop: 12 }}>
        <button className="btn btnSecondary" onClick={onCancel}>닫기</button>
        <button className="btn btnDanger" disabled={busy || !final} onClick={() => onConfirm(final)}>{busy ? "처리 중…" : "해지하기"}</button>
      </div>
    </div>
  );
}

// 결제 실패 → 결제수단을 고르고 다시 결제(모의). 자동으로 다시 결제하지 않는다.
function RetryCard({ s, onDone }: { s: Sub; onDone: () => void }) {
  const [m, setM] = useState<PayMethod>(s.pay_method === "card" ? "kakaopay" : "card");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function pay() {
    setBusy(true); setErr("");
    const r = await retryPayment(s.id, m);
    setBusy(false);
    if (r.error) return setErr(r.error);
    onDone();
  }
  return (
    <section className="card noticeCard alertCard section" role="alert" aria-labelledby="retry-title">
      <b id="retry-title">결제가 안 돼서 {kDate(s.pay_failed_for!, false)} 회차 출고를 멈췄어요</b>
      <p className="caption">{PAY_LABEL[s.pay_method]} 결제가 실패했어요(모의). 출고일 전까지 다른 결제수단으로 다시 결제하면 그대로 보내 드려요.
        결제하지 않으면 이번 회차는 건너뛰고 다음 회차에 다시 결제를 시도해요.</p>
      <div role="radiogroup" aria-label="결제수단" className="chips" style={{ marginTop: 10 }}>
        {(Object.keys(PAY_LABEL) as PayMethod[]).map((k) => (
          <button key={k} role="radio" aria-checked={m === k} className="chip" onClick={() => setM(k)}>{PAY_LABEL[k]}</button>
        ))}
      </div>
      {err && <p className="errText" role="alert">{err}</p>}
      <button className="btn btnPrimary btnBlock" style={{ marginTop: 10 }} disabled={busy} onClick={pay}>{busy ? "결제 중…" : `${won(s.amount)} 다시 결제하기 (모의)`}</button>
    </section>
  );
}
