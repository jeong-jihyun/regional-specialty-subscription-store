"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useUser } from "@/lib/useUser";
import Image from "next/image";
import { photoOf } from "@/components/Photo";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/my");

export default function Login() {
  const sp = useSearchParams();
  const router = useRouter();
  const user = useUser();
  const next = safeNext(sp.get("next"));
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(sp.get("error") ? "카카오 로그인을 마치지 못했어요. 다시 시도하거나 이메일로 로그인해 주세요." : "");
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (user) router.replace(next); }, [user, next, router]);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  useEffect(() => { if (step === "code") codeRef.current?.focus(); }, [step]);

  async function send() {
    setErr("");
    if (!EMAIL_RE.test(email.trim())) { setErr("이메일 주소를 다시 확인해 주세요."); return; }
    setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) { setErr(error.status === 429 ? "잠시 후 다시 요청해 주세요. (요청이 너무 잦아요)" : "인증번호를 보내지 못했어요. 잠시 후 다시 시도해 주세요."); return; }
    setStep("code"); setWait(60); setCode("");
  }

  async function verify(v = code) {
    if (v.length !== 6) return;
    setErr(""); setBusy(true);
    const { error } = await supabaseBrowser().auth.verifyOtp({ email: email.trim(), token: v, type: "email" });
    setBusy(false);
    if (error) { setErr("인증번호가 맞지 않거나 시간이 지났어요. 다시 확인해 주세요."); setCode(""); return; }
    router.replace(next);
  }

  async function kakao() {
    setErr(""); setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider: "kakao",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`, scopes: "profile_nickname profile_image" },
    });
    if (error) { setBusy(false); setErr("카카오 로그인을 시작하지 못했어요. 이메일로 로그인해 주세요."); }
  }

  return (
    <main className="page loginPage">
      <div className="loginSplit">
      <aside className="loginVisual" aria-hidden>
        {photoOf("hero") && <Image src={photoOf("hero")} alt="" fill sizes="520px" className="cover" />}
        <div className="loginVisualText">
          <b>산지에서 바로,<br />제철 그대로</b>
          <p>매주·격주·매월, 원하는 주기로 받아 보세요.</p>
        </div>
      </aside>
      <div className="loginBody">
      <h1 className="title">로그인</h1>
      <p className="sub">구독·주문·배송지를 관리하려면 로그인이 필요해요.</p>

      <section className="card formCard section">
        {step === "email" ? (
          <form onSubmit={(e) => { e.preventDefault(); send(); }}>
            <label className="field">
              <span className="label">이메일</span>
              <input className="input" type="email" inputMode="email" autoComplete="email" placeholder="example@email.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!err} aria-describedby="login-err" />
            </label>
            <button className="btn btnPrimary btnBlock" disabled={busy}>{busy ? "보내는 중…" : "인증번호 받기"}</button>
            <p className="caption" style={{ marginTop: 8 }}>처음이면 자동으로 가입돼요. 비밀번호는 필요 없어요.</p>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); verify(); }}>
            <p style={{ marginBottom: 12 }}><b>{email}</b> 로 보낸 6자리 숫자를 입력하세요.</p>
            <label className="field">
              <span className="label">인증번호</span>
              <input ref={codeRef} className="input codeInput num" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={code}
                onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) verify(v); }} aria-describedby="login-err" />
            </label>
            <button className="btn btnPrimary btnBlock" disabled={busy || code.length !== 6}>{busy ? "확인 중…" : "확인"}</button>
            <div className="rowBetween" style={{ marginTop: 10 }}>
              <button type="button" className="linkBtn" onClick={() => { setStep("email"); setErr(""); }}>이메일 바꾸기</button>
              <button type="button" className="linkBtn" disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? `다시 보내기 (${wait}초)` : "다시 보내기"}</button>
            </div>
            <p className="caption" style={{ marginTop: 8 }}>메일이 안 보이면 스팸함도 확인해 주세요.</p>
          </form>
        )}
        {err && <p id="login-err" className="errText" role="alert">{err}</p>}

        <div className="divider"><span>또는</span></div>
        <button type="button" className="btn kakaoBtn btnBlock" onClick={kakao} disabled={busy}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 4C6.9 4 3 7.2 3 11.1c0 2.5 1.6 4.7 4.1 5.9l-.9 3.4c-.1.3.3.6.6.4l4-2.6c.4 0 .8.1 1.2.1 5.1 0 9-3.2 9-7.1S17.1 4 12 4z"/></svg>
          카카오로 시작하기
        </button>
      </section>
      <p className="notice">로그인 시 이메일(또는 카카오 닉네임)만 저장하며, 결제 정보(카드번호)는 저장하지 않습니다.</p>
      </div>
      </div>
    </main>
  );
}
