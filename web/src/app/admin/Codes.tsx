"use client";
import { useState } from "react";
import { type Codes, type Producer, deleteCode, saveCategory, saveProducer, saveRegion } from "@/lib/admin";
import ImagePick from "./ImagePick";
import dynamic from "next/dynamic";
import { photoOf } from "@/components/Photo";

// 위지윅 편집기(TipTap)는 무거워서 생산자 소개를 고칠 때만 불러옴 (8단계 속도 점검)
const RichEditor = dynamic(() => import("./RichEditor"), { ssr: false, loading: () => <div className="skeleton" style={{ height: 220 }} role="status" aria-label="편집기 불러오는 중" /> });

// 기준정보 관리: 지역 · 분류 · 생산자 (코드는 자동으로 만들어짐)
export default function CodesPanel({ codes, reload }: { codes: Codes; reload: () => Promise<void> }) {
  const [sec, setSec] = useState<"producer" | "region" | "category">("producer");
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");
  async function run(p: Promise<string>, ok: string) {
    setErr(""); const e = await p; if (e) { setErr(e); return false; }
    setToast(ok); await reload(); return true;
  }
  return (
    <>
      <div className="chips" style={{ marginBottom: 10 }}>
        {([["producer", `생산자 ${codes.producers.length}`], ["region", `지역 ${codes.regions.length}`], ["category", `분류 ${codes.categories.length}`]] as const).map(([k, l]) => (
          <button key={k} role="radio" aria-checked={sec === k} className="chip" onClick={() => { setSec(k); setErr(""); setToast(""); }}>{l}</button>
        ))}
      </div>
      <div aria-live="polite">{toast && <p className="okText">{toast}</p>}</div>
      {err && <p className="errText" role="alert">{err}</p>}
      {sec === "region" && <SimpleList kind="region" rows={codes.regions.map((r) => ({ id: r.id, name: r.name, extra: r.en }))} extraLabel="영문 표기(상품 카드에 보임)"
        onSave={(id, name, extra) => run(saveRegion({ id, name, en: extra }), `'${name}' 저장했어요`)} onDelete={(id, name) => run(deleteCode("region", id), `'${name}' 지웠어요`)} />}
      {sec === "category" && <SimpleList kind="category" rows={codes.categories.map((c) => ({ id: c.id, name: c.name }))}
        onSave={(id, name) => run(saveCategory({ id, name }), `'${name}' 저장했어요`)} onDelete={(id, name) => run(deleteCode("category", id), `'${name}' 지웠어요`)} />}
      {sec === "producer" && <Producers codes={codes} onSave={(p) => run(saveProducer(p), `'${p.name}' 저장했어요`)} onDelete={(id, name) => run(deleteCode("producer", id), `'${name}' 지웠어요`)} />}
      <p className="caption" style={{ marginTop: 10 }}>코드(번호)는 자동으로 만들어져요. 상품·생산자가 쓰고 있는 항목은 지울 수 없어요.</p>
    </>
  );
}

type Row = { id: string; name: string; extra?: string };
function SimpleList({ kind, rows, extraLabel, onSave, onDelete }: {
  kind: string; rows: Row[]; extraLabel?: string; onSave: (id: string, name: string, extra: string) => Promise<boolean>; onDelete: (id: string, name: string) => Promise<boolean>;
}) {
  const [edit, setEdit] = useState<Row | null>(null);
  const [ask, setAsk] = useState("");
  const label = kind === "region" ? "지역" : "분류";
  return (
    <>
      {edit ? (
        <div className="card panel" style={{ marginBottom: 10 }}>
          <b>{edit.id ? `${label} 수정` : `새 ${label}`}</b>
          <div className="formGrid" style={{ marginTop: 8 }}>
            <label>{label} 이름<input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            {extraLabel && <label>{extraLabel}<input className="input" value={edit.extra ?? ""} placeholder="예: GANGWON" onChange={(e) => setEdit({ ...edit, extra: e.target.value })} /></label>}
          </div>
          <div className="btnRow" style={{ marginTop: 10 }}>
            <button className="btn btnSecondary" onClick={() => setEdit(null)}>닫기</button>
            <button className="btn btnPrimary" onClick={async () => { if (await onSave(edit.id, edit.name, edit.extra ?? "")) setEdit(null); }}>저장</button>
          </div>
        </div>
      ) : <button className="btn btnSecondary btnSm" style={{ marginBottom: 10 }} onClick={() => setEdit({ id: "", name: "", extra: "" })}>+ 새 {label}</button>}
      <ul className="postList">{rows.map((r) => (
        <li key={r.id} className="card post codeItem">
          <span style={{ minWidth: 0 }}><b>{r.name}</b>{r.extra && <span className="caption"> · {r.extra}</span>}<span className="caption num" style={{ display: "block" }}>{r.id}</span></span>
          {ask === r.id ? (
            <span className="btnRow"><button className="btn btnSecondary btnSm" onClick={() => setAsk("")}>취소</button>
              <button className="btn btnDanger btnSm" onClick={async () => { await onDelete(r.id, r.name); setAsk(""); }}>지우기</button></span>
          ) : (
            <span className="btnRow"><button className="btn btnSecondary btnSm" onClick={() => setEdit(r)}>수정</button>
              <button className="btn btnSecondary btnSm" onClick={() => setAsk(r.id)}>삭제</button></span>
          )}
        </li>
      ))}</ul>
    </>
  );
}

function Producers({ codes, onSave, onDelete }: { codes: Codes; onSave: (p: Partial<Producer>) => Promise<boolean>; onDelete: (id: string, name: string) => Promise<boolean> }) {
  const [edit, setEdit] = useState<Partial<Producer> | null>(null);
  const [ask, setAsk] = useState("");
  const [region, setRegion] = useState("all");
  const rname = (id: string) => codes.regions.find((r) => r.id === id)?.name ?? id;
  const shown = codes.producers.filter((p) => region === "all" || p.region_id === region);
  return (
    <>
      {edit ? (
        <div className="card panel" style={{ marginBottom: 10 }}>
          <b>{edit.id ? "생산자 수정" : "새 생산자"}</b>
          <div className="formGrid" style={{ marginTop: 8 }}>
            <label>이름<input className="input" value={edit.name ?? ""} placeholder="예: 서귀포 감귤농가" onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            <label>지역<select className="input" value={edit.region_id} onChange={(e) => setEdit({ ...edit, region_id: e.target.value })}>{codes.regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            <label>위치<input className="input" value={edit.place ?? ""} placeholder="예: 제주 서귀포시" onChange={(e) => setEdit({ ...edit, place: e.target.value })} /></label>
            <label>시작 연도<input className="input num" inputMode="numeric" value={edit.since ?? ""} placeholder="예: 2008" onChange={(e) => setEdit({ ...edit, since: e.target.value ? Number(e.target.value.replace(/\D/g, "").slice(0, 4)) : null })} /></label>
          </div>
          <span className="caption" style={{ display: "block", marginTop: 10 }}>산지 사진 (상품 화면 &lsquo;생산자&rsquo; 칸에 보여요)</span>
          <ImagePick folder="producers" k={edit.id || edit.region_id || "new"} value={edit.image_url} fallback={edit.id ? photoOf(edit.id) : undefined} onChange={(u) => setEdit({ ...edit, image_url: u })} />
          <span className="caption" style={{ display: "block", marginTop: 10 }}>소개 (사진·소제목·목록을 넣을 수 있어요)</span>
          <RichEditor key={edit.id || "new"} value={edit.story ?? ""} imageKey={edit.id || edit.region_id || "new"} onChange={(html) => setEdit((x) => ({ ...x, story: html }))} />
          <div className="btnRow" style={{ marginTop: 10 }}>
            <button className="btn btnSecondary" onClick={() => setEdit(null)}>닫기</button>
            <button className="btn btnPrimary" onClick={async () => { if (await onSave(edit)) setEdit(null); }}>저장</button>
          </div>
        </div>
      ) : (
        <div className="rowBetween" style={{ marginBottom: 10, gap: 8 }}>
          <select className="input" style={{ maxWidth: 180 }} value={region} onChange={(e) => setRegion(e.target.value)} aria-label="지역으로 거르기">
            <option value="all">전체 지역</option>{codes.regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <button className="btn btnSecondary btnSm" onClick={() => setEdit({ name: "", region_id: region !== "all" ? region : codes.regions[0]?.id, place: "", story: "", since: null })}>+ 새 생산자</button>
        </div>
      )}
      <ul className="postList">{shown.map((p) => (
        <li key={p.id} className="card post">
          <div className="rowBetween"><b className="ellipsis">{p.name}</b><span className="pill">{rname(p.region_id)}</span></div>
          <span className="caption ellipsis" style={{ display: "block" }}>{p.place}{p.since ? ` · ${p.since}년부터` : ""} · <span className="num">{p.id}</span></span>
          {p.story && <p className="caption ellipsis" style={{ display: "block" }}>{p.story.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}</p>}
          <div className="btnRow" style={{ marginTop: 8, justifyContent: "flex-end" }}>
            {ask === p.id ? <>
              <button className="btn btnSecondary btnSm" onClick={() => setAsk("")}>취소</button>
              <button className="btn btnDanger btnSm" onClick={async () => { await onDelete(p.id, p.name); setAsk(""); }}>지우기</button>
            </> : <>
              <button className="btn btnSecondary btnSm" onClick={() => setEdit(p)}>수정</button>
              <button className="btn btnSecondary btnSm" onClick={() => setAsk(p.id)}>삭제</button>
            </>}
          </div>
        </li>
      ))}</ul>
    </>
  );
}
