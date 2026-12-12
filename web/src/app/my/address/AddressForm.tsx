"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useUser } from "@/lib/useUser";
import { formatPhone, isPhone } from "@/lib/format";
import Icon from "@/components/Icon";

type DaumData = { zonecode: string; roadAddress: string; jibunAddress: string; buildingName: string; apartment: string };
declare global { interface Window { daum?: { Postcode: new (o: { oncomplete: (d: DaumData) => void; width: string; height: string; theme?: Record<string, string>; hideMapBtn?: boolean; hideEngBtn?: boolean; autoMappingRoad?: boolean }) => { embed: (el: HTMLElement) => void } } } }

const LABELS = ["집", "회사", "부모님", "기타"];
const MEMOS = ["", "문 앞에 놓아 주세요", "경비실에 맡겨 주세요", "배송 전 연락 주세요", "신선식품이라 바로 받을게요"];

export default function AddressForm() {
  const sp = useSearchParams();
  const id = sp.get("id");
  const raw = sp.get("back") || "";
  const back = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/my"; // 다른 사이트로 보내지 않음
  const router = useRouter();
  const user = useUser();
  const [f, setF] = useState({ label: "집", recipient: "", phone: "", zip: "", addr1: "", addr2: "", memo: "", is_default: false });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [finder, setFinder] = useState(false);
  const [scriptOk, setScriptOk] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const addr2Ref = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  // 주소 찾기 창: 열리면 닫기 버튼으로 초점, Esc로 닫기, 닫히면 원래 자리로 초점 돌려줌
  useEffect(() => {
    if (!finder) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFinder(false); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); openerRef.current?.focus?.(); };
  }, [finder]);

  useEffect(() => { if (user === null) router.replace(`/login?next=${encodeURIComponent(`/my/address${id ? `?id=${id}` : ""}`)}`); }, [user, id, router]);
  useEffect(() => {
    if (!user) return;
    const sb = supabaseBrowser();
    if (id) {
      sb.from("store_addresses").select("*").eq("id", id).maybeSingle().then(({ data }) => { if (data) setF(data); });
    } else {
      // 처음 등록이면 기본 배송지로, 받는 분은 내 정보에서 채움
      Promise.all([sb.from("store_addresses").select("id", { count: "exact", head: true }), sb.from("store_profiles").select("name, phone").maybeSingle()])
        .then(([c, p]) => setF((x) => ({ ...x, is_default: (c.count ?? 0) === 0, recipient: p.data?.name ?? "", phone: p.data?.phone ?? "" })));
    }
  }, [user, id]);

  useEffect(() => {
    if (!finder || !scriptOk || !boxRef.current || !window.daum) return;
    boxRef.current.innerHTML = "";
    new window.daum.Postcode({
      width: "100%", height: "100%",
      // 산지한입 색으로 맞춤 (배경·글자·강조·테두리)
      theme: {
        bgColor: "#F7F7F2", searchBgColor: "#FFFFFF", contentBgColor: "#FFFFFF", pageBgColor: "#F7F7F2",
        textColor: "#20251F", queryTextColor: "#20251F", postcodeTextColor: "#24513D", emphTextColor: "#24513D", outlineColor: "#E5E8E1",
      },
      hideMapBtn: true, hideEngBtn: true, autoMappingRoad: true,
      oncomplete: (d) => {
        const extra = [d.buildingName && d.apartment === "Y" ? d.buildingName : ""].filter(Boolean).join("");
        setF((x) => ({ ...x, zip: d.zonecode, addr1: (d.roadAddress || d.jibunAddress) + (extra ? ` (${extra})` : "") }));
        setErrs((e) => ({ ...e, zip: "" }));
        setFinder(false);
        setTimeout(() => addr2Ref.current?.focus(), 50);
      },
    }).embed(boxRef.current);
  }, [finder, scriptOk]);

  const set = (k: keyof typeof f) => (v: string | boolean) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: "" })); };

  async function save() {
    const e: Record<string, string> = {};
    if (!f.recipient.trim()) e.recipient = "받는 분 이름을 입력해 주세요.";
    if (!isPhone(f.phone)) e.phone = "휴대폰 번호를 다시 확인해 주세요. 예) 010-1234-5678";
    if (!f.zip || !f.addr1) e.zip = "주소 찾기로 주소를 선택해 주세요.";
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const sb = supabaseBrowser();
    const row = { label: f.label, recipient: f.recipient.trim(), phone: f.phone, zip: f.zip, addr1: f.addr1, addr2: f.addr2.trim(), memo: f.memo, user_id: user!.id };
    const res = id ? await sb.from("store_addresses").update(row).eq("id", id).select("id").single()
                   : await sb.from("store_addresses").insert({ ...row, is_default: false }).select("id").single();
    if (!res.error && f.is_default) await sb.rpc("store_set_default_address", { p_id: res.data.id });
    setBusy(false);
    if (res.error) { setErrs({ form: "저장하지 못했어요. 다시 시도해 주세요." }); return; }
    router.replace(back);
  }

  if (!user) return <main id="main" tabIndex={-1} className="page narrow"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 300 }} /></main>;

  return (
    <main id="main" tabIndex={-1} className="page formPage">
      <Script src="https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js" strategy="afterInteractive" onReady={() => setScriptOk(true)} />
      <Link href={back} className="btn btnGhost backLink"><Icon name="back" size={18} />마이</Link>
      <h1 className="title">{id ? "배송지 수정" : "새 배송지"}</h1>

      <section className="card formCard section">
        <div className="formGrid">
          <div className="field span2"><span className="label">이름표</span>
            <div className="chips" role="radiogroup" aria-label="배송지 이름표">
              {LABELS.map((l) => <button key={l} type="button" role="radio" className="chip" aria-checked={f.label === l} onClick={() => set("label")(l)}>{l}</button>)}
            </div></div>
          <label className="field"><span className="label">받는 분</span>
            <input className="input" value={f.recipient} maxLength={20} autoComplete="name" onChange={(e) => set("recipient")(e.target.value)} aria-invalid={!!errs.recipient} />
            {errs.recipient && <span className="errText">{errs.recipient}</span>}</label>
          <label className="field"><span className="label">휴대폰</span>
            <input className="input num" inputMode="tel" autoComplete="tel" placeholder="010-1234-5678" value={f.phone} onChange={(e) => set("phone")(formatPhone(e.target.value))} aria-invalid={!!errs.phone} />
            {errs.phone && <span className="errText">{errs.phone}</span>}</label>
          <div className="field span2"><span className="label">주소</span>
            <div className="zipRow">
              <input className="input num" value={f.zip} placeholder="우편번호" readOnly aria-label="우편번호" onClick={() => setFinder(true)} />
              <button type="button" className="btn btnSecondary" onClick={() => setFinder(true)}>주소 찾기</button>
            </div>
            <div className="addrRow">
              <input className="input" value={f.addr1} placeholder="주소 찾기를 눌러 선택" readOnly aria-label="기본 주소" onClick={() => setFinder(true)} aria-invalid={!!errs.zip} />
              <input ref={addr2Ref} className="input" value={f.addr2} maxLength={60} placeholder="상세 주소 (동·호수)" aria-label="상세 주소" onChange={(e) => set("addr2")(e.target.value)} />
            </div>
            {errs.zip && <span className="errText">{errs.zip}</span>}</div>
          <label className="field"><span className="label">배송 요청사항</span>
            <select className="input" value={f.memo} onChange={(e) => set("memo")(e.target.value)}>
              {MEMOS.map((m) => <option key={m} value={m}>{m || "선택 안 함"}</option>)}
            </select></label>
          <div className="field toggleField"><label className="toggle"><input type="checkbox" checked={f.is_default} onChange={(e) => set("is_default")(e.target.checked)} />기본 배송지로 설정</label></div>
        </div>
        {errs.form && <p className="errText" role="alert">{errs.form}</p>}
        <div className="formActions">
          <Link href={back} className="btn btnSecondary">취소</Link>
          <button className="btn btnPrimary" onClick={save} disabled={busy}>{busy ? "저장 중…" : "저장"}</button>
        </div>
      </section>

      {finder && (
        <div className="sheetBack" role="dialog" aria-modal="true" aria-label="주소 찾기" onClick={() => setFinder(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="rowBetween sheetHead"><b>주소 찾기</b><button ref={closeRef} className="linkBtn" onClick={() => setFinder(false)}>닫기</button></div>
            <div ref={boxRef} className="postcodeBox">{!scriptOk && <p className="caption" style={{ padding: 16 }}>주소 검색을 불러오는 중…</p>}</div>
          </div>
        </div>
      )}
    </main>
  );
}
