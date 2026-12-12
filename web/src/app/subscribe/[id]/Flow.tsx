"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CYCLE_LABEL, won, type Cycle, type Product } from "@/lib/catalog";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useUser } from "@/lib/useUser";
import {
  CHARGE_BEFORE, CUTOFF_DAYS, MAX_QTY, PAY_LABEL, type PayMethod,
  chargeDate, changeDeadline, firstShipOptions, isValidFirstShip, kDate, kstToday, retryPlan, shipDates,
} from "@/lib/subscription";
import type { Address } from "@/app/my/My";
import Icon from "@/components/Icon";
import Photo from "@/components/Photo";
import { type Coupon, benefit, discountOf, loadMyCoupons, usable } from "@/lib/community";

type Draft = { cycle: Cycle; qty: number; first: string; addressId: string; pay: PayMethod | ""; testFail: boolean; step: number };
type Done = { code: string; next_ship: string; next_charge: string; amount: number; first_discount?: number };
const STEPS = ["주기·첫 배송일", "배송지", "결제수단", "동의·신청"];
const key = (id: string) => `sj-sub-draft-${id}`;

export default function Flow({ p, initialCycle }: { p: Product; initialCycle: Cycle }) {
  const user = useUser();
  const today = useMemo(() => kstToday(), []);
  const [d, setD] = useState<Draft>({ cycle: initialCycle, qty: 1, first: "", addressId: "", pay: "", testFail: false, step: 0 });
  const [addrs, setAddrs] = useState<Address[] | null>(null);
  const [agree, setAgreeRaw] = useState({ terms: false, privacy: false, billing: false });
  const setAgree = (v: typeof agree) => { setErr(""); setAgreeRaw(v); };
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState<"" | "run" | "ok" | "fail">("");
  const [done, setDone] = useState<Done | null>(null);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [coupon, setCoupon] = useState("");

  // 배송지 등록 후 돌아와도 고른 내용이 남도록 (이 기기 이 탭에서만)
  useEffect(() => {
    try {
      const s = sessionStorage.getItem(key(p.id));
      if (s) { const v = JSON.parse(s) as Draft & { at?: number }; if (Date.now() - (v.at ?? 0) < 30 * 60_000 && p.cycles.includes(v.cycle)) setD({ ...v, first: isValidFirstShip(v.first, today) ? v.first : "" }); }
    } catch { /* 저장소를 못 쓰면 처음부터 */ }
  }, [p.id, p.cycles, today]);
  useEffect(() => { try { sessionStorage.setItem(key(p.id), JSON.stringify({ ...d, at: Date.now() })); } catch { /* 무시 */ } }, [d, p.id]);

  const loadAddrs = useCallback(async () => {
    const { data, error } = await supabaseBrowser().from("store_addresses").select("*").order("is_default", { ascending: false }).order("created_at");
    const list = error ? [] : (data as Address[]);
    setAddrs(list);
    setD((x) => (x.addressId && list.some((a) => a.id === x.addressId)) ? x : { ...x, addressId: list[0]?.id ?? "" });
  }, []);
  useEffect(() => { if (user) loadAddrs(); }, [user, loadAddrs]);
  useEffect(() => { if (user) loadMyCoupons().then((r) => setCoupons(r.list)); }, [user]);

  const set = (v: Partial<Draft>) => { setErr(""); setD((x) => ({ ...x, ...v })); };
  const go = (step: number) => { setErr(""); setD((x) => ({ ...x, step })); window.scrollTo({ top: 0 }); };
  const amount = p.price * d.qty + p.shippingFee;
  const okCoupons = usable(coupons, "first_sub", amount);
  const picked = okCoupons.find((c) => c.code === coupon);
  const firstDiscount = discountOf(picked, amount);
  const addr = addrs?.find((a) => a.id === d.addressId);
  const back = `/subscribe/${p.id}`;

  if (user === undefined) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 320 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page">
      <h1 className="title">구독 신청</h1>
      <p className="sub">{p.name}</p>
      <section className="card soon section">
        <span className="soonIcon"><Icon name="user" size={28} /></span>
        <h2 className="soonTitle">로그인이 필요해요</h2>
        <p className="caption" style={{ marginTop: 6 }}>구독 정보와 배송지를 안전하게 보관하기 위해 로그인 후 신청할 수 있어요.</p>
        <Link href={`/login?next=${encodeURIComponent(back + `?cycle=${d.cycle}`)}`} className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인하고 계속하기</Link>
      </section>
    </main>
  );

  if (done) return <Complete p={p} d={d} done={done} addr={addr} />;

  function next() {
    if (d.step === 0) {
      if (!d.first) return setErr("첫 배송일을 달력에서 골라 주세요.");
      return go(1);
    }
    if (d.step === 1) {
      if (!addr) return setErr("배송지를 선택하거나 새로 등록해 주세요.");
      return go(2);
    }
    if (d.step === 2) {
      if (!d.pay) return setErr("결제수단을 골라 주세요.");
      if (checking !== "ok") return setErr("'결제수단 확인'을 눌러 확인을 마쳐 주세요.");
      return go(3);
    }
  }

  function verify() {
    if (!d.pay) return setErr("결제수단을 먼저 골라 주세요.");
    setErr(""); setChecking("run");
    // 실패 시험 중이면 첫 확인만 실패하고 '다시 시도'는 통과 (재시도 흐름 체험)
    const fail = d.testFail && checking !== "fail";
    setTimeout(() => setChecking(fail ? "fail" : "ok"), 900);
  }

  async function submit() {
    if (!agree.terms || !agree.privacy || !agree.billing) return setErr("필수 항목에 모두 동의해 주세요.");
    setBusy(true); setErr("");
    const { data, error } = await supabaseBrowser().rpc("store_create_subscription", {
      p_product: p.id, p_cycle: d.cycle, p_qty: d.qty, p_first_ship: d.first, p_address: d.addressId,
      p_pay_method: d.pay, p_test_fail: d.testFail, p_agree_terms: agree.terms && agree.privacy, p_agree_billing: agree.billing, p_coupon: picked?.code ?? null,
    });
    setBusy(false);
    if (error) {
      const missing = error.code === "PGRST202" || error.code === "42P01" || /could not find the function/i.test(error.message);
      setErr(missing ? "구독 신청 기능을 준비 중이에요. (서버 설정 전) 잠시 후 다시 시도해 주세요." : error.message || "신청하지 못했어요. 다시 시도해 주세요.");
      return;
    }
    const row = (Array.isArray(data) ? data[0] : data) as Done;
    try { sessionStorage.removeItem(key(p.id)); } catch { /* 무시 */ }
    setDone(row); window.scrollTo({ top: 0 });
  }

  return (
    <main id="main" tabIndex={-1} className="page detail">
      <Link href={`/products/${p.id}`} className="btn btnGhost backLink"><Icon name="back" size={18} />상품으로</Link>
      <h1 className="title">구독 신청</h1>
      <ol className="steps section" aria-label="신청 단계">
        {STEPS.map((t, i) => (
          <li key={t} aria-current={i === d.step ? "step" : undefined} className={i < d.step ? "done" : ""}>
            <span className="stepNo num">{i < d.step ? <Icon name="check" size={14} /> : i + 1}</span><span className="stepT">{t}</span>
          </li>
        ))}
      </ol>

      <div className="subGrid section">
        <div className="subMain">
          {d.step === 0 && (
            <>
              <section aria-labelledby="c-title">
                <div className="sectionHead"><h2 id="c-title">배송 주기</h2></div>
                <div role="radiogroup" aria-labelledby="c-title" className="chips">
                  {p.cycles.map((c) => <button key={c} role="radio" aria-checked={d.cycle === c} className="chip" onClick={() => set({ cycle: c })}>{CYCLE_LABEL[c]}</button>)}
                </div>
              </section>
              <section className="section" aria-labelledby="q-title">
                <div className="sectionHead"><h2 id="q-title">수량</h2><span>회차마다 {p.weight} × {d.qty}</span></div>
                <div className="qty card">
                  <button className="iconBtn" aria-label="수량 줄이기" disabled={d.qty <= 1} onClick={() => set({ qty: d.qty - 1 })}>−</button>
                  <b className="num" aria-live="polite">{d.qty}</b>
                  <button className="iconBtn" aria-label="수량 늘리기" disabled={d.qty >= MAX_QTY} onClick={() => set({ qty: d.qty + 1 })}>+</button>
                </div>
              </section>
              <section className="section" aria-labelledby="f-title">
                <div className="sectionHead"><h2 id="f-title">첫 배송일</h2><span>오늘+4일부터 · 일·월 제외</span></div>
                <Calendar today={today} value={d.first} onPick={(v) => set({ first: v })} />
                {d.first && <p className="caption" style={{ marginTop: 8 }}>이후 배송: {shipDates(d.first, d.cycle, 4).map((x) => kDate(x, false)).join(" → ")} …</p>}
              </section>
            </>
          )}

          {d.step === 1 && (
            <section aria-labelledby="a-title">
              <div className="sectionHead"><h2 id="a-title">배송지</h2><Link href={`/my/address?back=${encodeURIComponent(back)}`}>+ 새 배송지</Link></div>
              {addrs === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 120 }} /> : addrs.length === 0 ? (
                <div className="card empty"><b>등록된 배송지가 없어요</b>배송지를 등록하면 이 화면으로 돌아와요.
                  <div style={{ marginTop: 14 }}><Link href={`/my/address?back=${encodeURIComponent(back)}`} className="btn btnPrimary">배송지 등록</Link></div></div>
              ) : (
                <div role="radiogroup" aria-labelledby="a-title" style={{ display: "grid", gap: 8 }}>
                  {addrs.map((a) => (
                    <button key={a.id} role="radio" aria-checked={d.addressId === a.id} className="option" onClick={() => set({ addressId: a.id })}>
                      <span className="radioDot" aria-hidden />
                      <span style={{ minWidth: 0 }}>
                        <b>{a.label}</b>{a.is_default && <span className="pill pillGreen">기본</span>}
                        <span className="caption" style={{ display: "block" }}>{a.recipient} · <span className="num">{a.phone}</span></span>
                        <span className="caption ellipsis" style={{ display: "block" }}>({a.zip}) {a.addr1} {a.addr2}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {d.step === 2 && (
            <section aria-labelledby="p-title">
              <div className="sectionHead"><h2 id="p-title">결제수단</h2><span className="pill">모의 결제</span></div>
              <div role="radiogroup" aria-labelledby="p-title" style={{ display: "grid", gap: 8 }}>
                {(Object.keys(PAY_LABEL) as PayMethod[]).map((m) => (
                  <button key={m} role="radio" aria-checked={d.pay === m} className="option" onClick={() => { set({ pay: m }); setChecking(""); }}>
                    <span className="radioDot" aria-hidden /><b>{PAY_LABEL[m]}</b>
                  </button>
                ))}
              </div>
              <label className="card switchRow section">
                <span><b>결제 실패 상황으로 시험하기</b><span className="caption" style={{ display: "block" }}>켜면 첫 확인이 한 번 실패해요(다시 시도하면 통과). 신청 후 회차 결제도 실패로 처리돼 재시도·일시정지 흐름을 볼 수 있어요.</span></span>
                <input type="checkbox" role="switch" checked={d.testFail} onChange={(e) => { set({ testFail: e.target.checked }); setChecking(""); }} />
              </label>
              <button className="btn btnSecondary btnBlock" style={{ marginTop: 12 }} onClick={verify} disabled={checking === "run"}>
                {checking === "run" ? "확인 중…" : checking === "fail" ? "다시 시도" : "결제수단 확인"}
              </button>
              <div aria-live="polite">
                {checking === "ok" && <p className="okText"><Icon name="check" size={16} />{PAY_LABEL[d.pay as PayMethod]} 확인 완료 (모의) · 지금은 결제되지 않아요</p>}
                {checking === "fail" && <p className="errText">결제수단 확인에 실패했어요(모의). &lsquo;다시 시도&rsquo;를 눌러 주세요.</p>}
              </div>
              <p className="caption" style={{ marginTop: 12 }}>카드번호 등 결제 정보는 입력받지도, 저장하지도 않아요. 실제 결제는 일어나지 않습니다.</p>
            </section>
          )}

          {d.step === 3 && (
            <section aria-labelledby="g-title">
              {okCoupons.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <div className="sectionHead"><h2 id="cp-title">쿠폰</h2><span>첫 회차에 적용</span></div>
                  <div role="radiogroup" aria-labelledby="cp-title" style={{ display: "grid", gap: 8 }}>
                    <button role="radio" aria-checked={!picked} className="option" onClick={() => setCoupon("")}><span className="radioDot" aria-hidden /><b>쿠폰 안 씀</b></button>
                    {okCoupons.map((c) => (
                      <button key={c.code} role="radio" aria-checked={picked?.code === c.code} className="option" onClick={() => setCoupon(c.code)}>
                        <span className="radioDot" aria-hidden /><span style={{ minWidth: 0 }}><b>{c.title}</b><span className="caption" style={{ display: "block" }}>{benefit(c)} · −{won(discountOf(c, amount))}</span></span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="sectionHead"><h2 id="g-title">약관 동의</h2></div>
              <div className="card agreeList">
                <label className="agreeAll"><input type="checkbox" checked={agree.terms && agree.privacy && agree.billing}
                  onChange={(e) => setAgree({ terms: e.target.checked, privacy: e.target.checked, billing: e.target.checked })} /><b>전체 동의</b></label>
                <label><input type="checkbox" checked={agree.terms} onChange={(e) => setAgree({ ...agree, terms: e.target.checked })} />[필수] 정기배송 이용약관 <Link href="/terms" target="_blank" className="linkBtn">보기</Link></label>
                <label><input type="checkbox" checked={agree.privacy} onChange={(e) => setAgree({ ...agree, privacy: e.target.checked })} />[필수] 개인정보 수집·이용 (이름·연락처·주소, 배송 목적) <Link href="/privacy" target="_blank" className="linkBtn">보기</Link></label>
                <label><input type="checkbox" checked={agree.billing} onChange={(e) => setAgree({ ...agree, billing: e.target.checked })} />
                  <span>[필수] 정기결제 동의 — 매 회차 <b>출고 {CHARGE_BEFORE}일 전</b> {PAY_LABEL[d.pay as PayMethod] ?? "선택한 결제수단"}으로 <b className="num">{won(amount)}</b>이 결제돼요</span></label>
              </div>
              <ul className="ruleList caption">
                <li>구성·주기 변경, 건너뛰기, 해지는 출고 {CUTOFF_DAYS}일 전까지 할 수 있어요.</li>
                <li>결제가 실패하면 1일 뒤, 다시 3일 뒤 재시도하고 그래도 실패하면 구독을 일시정지하고 알려 드려요.</li>
                <li>예시 서비스예요. 실제 결제·배송은 일어나지 않아요.</li>
              </ul>
            </section>
          )}
        </div>

        <aside className="subAside">
          <section className="card summary" aria-label="신청 요약">
            <div className="sumHead">
              <div className={`sumPhoto tone-${p.tone}`}><Photo k={p.id} emoji={p.emoji} alt="" className="cover" sizes="64px" /></div>
              <div style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: "block" }}>{p.name}</b><span className="caption">{p.weight} × {d.qty} · {CYCLE_LABEL[d.cycle]}</span></div>
            </div>
            <div className="infoList sumList">
              <div><span>첫 배송일</span><b>{d.first ? kDate(d.first) : "미선택"}</b></div>
              {d.first && <div><span>첫 결제 예정</span><b>{kDate(chargeDate(d.first))}</b></div>}
              {d.step >= 1 && <div><span>배송지</span><b className="ellipsis">{addr ? `${addr.label} · ${addr.recipient}` : "미선택"}</b></div>}
              {d.step >= 2 && <div><span>결제수단</span><b>{d.pay ? PAY_LABEL[d.pay] : "미선택"}</b></div>}
            </div>
            <div className="priceBox" style={{ marginTop: 0 }}>
              <div><span>상품 금액</span><b className="num">{won(p.price * d.qty)}</b></div>
              <div><span>배송비</span><b className="num">{p.shippingFee ? won(p.shippingFee) : "무료"}</b></div>
              <div className="total"><span>회차당 결제</span><b className="num">{won(amount)}</b></div>
              {firstDiscount > 0 && <div><span>첫 회차 쿠폰 할인</span><b className="num">−{won(firstDiscount)} → {won(amount - firstDiscount)}</b></div>}
            </div>
          </section>
        </aside>
      </div>

      <div className="ctaBar">
        {err && <p className="errText ctaErr" role="alert">{err}</p>}
        <div className="ctaInner subCta">
          {d.step > 0 && <button className="btn btnSecondary" onClick={() => go(d.step - 1)}>이전</button>}
          {d.step < 3
            ? <button className="btn btnPrimary" onClick={next}>다음</button>
            : <button className="btn btnPrimary" onClick={submit} disabled={busy}>{busy ? "신청 중…" : `구독 신청 · 회차당 ${won(amount)}`}</button>}
        </div>
      </div>
    </main>
  );
}

function Calendar({ today, value, onPick }: { today: string; value: string; onPick: (v: string) => void }) {
  const opts = useMemo(() => new Set(firstShipOptions(today)), [today]);
  const months = useMemo(() => { const s = new Set<string>(); opts.forEach((d) => s.add(d.slice(0, 7))); return [...s]; }, [opts]);
  const [mi, setMi] = useState(() => Math.max(0, months.indexOf((value || [...opts][0]).slice(0, 7))));
  const ym = months[mi]; const [y, m] = ym.split("-").map(Number);
  const startDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(startDow).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`)];
  return (
    <div className="card cal">
      <div className="calHead">
        <button className="iconBtn" aria-label="이전 달" disabled={mi === 0} onClick={() => setMi(mi - 1)}><Icon name="back" size={18} /></button>
        <b className="num">{y}년 {m}월</b>
        <button className="iconBtn flipX" aria-label="다음 달" disabled={mi === months.length - 1} onClick={() => setMi(mi + 1)}><Icon name="back" size={18} /></button>
      </div>
      <div className="calGrid" role="grid" aria-label={`${y}년 ${m}월 첫 배송일 선택`}>
        {["일", "월", "화", "수", "목", "금", "토"].map((w) => <span key={w} className="calDow" aria-hidden>{w}</span>)}
        {cells.map((c, i) => c === null ? <span key={`e${i}`} /> : (
          <button key={c} className="calDay num" disabled={!opts.has(c)} aria-pressed={value === c} aria-label={kDate(c)} onClick={() => onPick(c)}>{Number(c.slice(8))}</button>
        ))}
      </div>
    </div>
  );
}

function Complete({ p, d, done, addr }: { p: Product; d: Draft; done: Done; addr?: Address }) {
  const plan = retryPlan(done.next_charge);
  return (
    <main id="main" tabIndex={-1} className="page">
      <section className="card doneCard">
        <span className="soonIcon"><Icon name="check" size={28} /></span>
        <h1 className="title">구독 신청이 완료됐어요</h1>
        <p className="sub">구독 번호 <b className="num">{done.code}</b></p>
      </section>
      <div className="subGrid section">
        <section className="card infoList subMain" aria-label="구독 내용">
          <div><span>상품</span><b>{p.name} × {d.qty}</b></div>
          <div><span>주기</span><b>{CYCLE_LABEL[d.cycle]}</b></div>
          <div><span>첫 출고일</span><b>{kDate(done.next_ship)}</b></div>
          <div><span>다음 결제일</span><b>{kDate(done.next_charge)} · {won(done.amount - (done.first_discount ?? 0))}</b></div>
          {(done.first_discount ?? 0) > 0 && <div><span>첫 회차 쿠폰 할인</span><b>−{won(done.first_discount!)} (2회차부터 {won(done.amount)})</b></div>}
          <div><span>변경·건너뛰기 마감</span><b>{kDate(changeDeadline(done.next_ship))}까지</b></div>
          <div><span>배송지</span><b>{addr ? `${addr.label} · ${addr.recipient}` : "-"}</b></div>
          <div><span>결제수단</span><b>{d.pay ? PAY_LABEL[d.pay] : "-"} (모의)</b></div>
        </section>
        <aside className="subAside">
          <section className="card" style={{ padding: 16 }}>
            <b>결제 일정 안내</b>
            <p className="caption" style={{ marginTop: 6 }}>지금은 결제되지 않았어요. {kDate(done.next_charge)}에 처음 결제돼요.</p>
            {d.testFail && (
              <ol className="ruleList caption" style={{ marginTop: 8 }}>
                <li>결제 실패 시험 중: {kDate(done.next_charge, false)} 결제 실패 예정</li>
                {plan.retries.map((r, i) => <li key={r}>{kDate(r, false)} {i + 1}차 재시도</li>)}
                <li>그래도 실패하면 {kDate(plan.pauseOn, false)} 일시정지 + 안내</li>
              </ol>
            )}
          </section>
        </aside>
      </div>
      <div className="btnRow section">
        <Link href="/browse" className="btn btnSecondary">더 둘러보기</Link>
        <Link href="/subscriptions" className="btn btnPrimary">나의 구독 보기</Link>
      </div>
    </main>
  );
}
