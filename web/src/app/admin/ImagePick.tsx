"use client";
import { useRef, useState } from "react";
import { uploadImage } from "@/lib/admin";

// 사진 고르기 → 줄여서 올리기 → 미리보기. 지우면 사이트 기본 사진(또는 없음)으로 돌아감
export default function ImagePick({ folder, k, value, fallback, onChange }: {
  folder: "products" | "producers"; k: string; value?: string | null; fallback?: string; onChange: (url: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const shown = value || fallback;
  async function pick(f?: File) {
    if (!f) return;
    setBusy(true); setErr("");
    const r = await uploadImage(folder, k, f);
    setBusy(false);
    if (r.error) setErr(r.error); else onChange(r.url!);
    if (ref.current) ref.current.value = "";
  }
  return (
    <div className="imgPick">
      {/* eslint-disable-next-line @next/next/no-img-element -- 운영자 미리보기 */}
      <div className="imgPrev">{shown ? <img src={shown} alt="" /> : <span className="caption">사진 없음</span>}</div>
      <div style={{ minWidth: 0 }}>
        <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
        <div className="btnRow">
          <button type="button" className="btn btnSecondary btnSm" disabled={busy} onClick={() => ref.current?.click()}>{busy ? "올리는 중…" : value ? "사진 바꾸기" : "사진 올리기"}</button>
          {value && <button type="button" className="btn btnSecondary btnSm" onClick={() => onChange("")}>올린 사진 빼기</button>}
        </div>
        <p className="caption" style={{ marginTop: 4 }}>{value ? "올린 사진이 쓰여요" : fallback ? "지금은 사이트 기본 사진이 쓰여요" : "가로 사진 권장 · 저장을 눌러야 반영돼요"}</p>
        {err && <p className="errText" role="alert">{err}</p>}
      </div>
    </div>
  );
}
