"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { loginMethod, useUser } from "@/lib/useUser";
import { formatPhone, isPhone } from "@/lib/format";
import Icon from "@/components/Icon";
import { isAdmin } from "@/lib/admin";

export type Address = { id: string; label: string; recipient: string; phone: string; zip: string; addr1: string; addr2: string; memo: string; is_default: boolean };

export default function My() {
  const user = useUser();
  const [admin, setAdmin] = useState(false);
  useEffect(() => { if (user) isAdmin().then(setAdmin); }, [user]);
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [editing, setEditing] = useState(false);
  const [addrs, setAddrs] = useState<Address[] | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const sb = supabaseBrowser();
    const [{ data: prof }, { data: list, error }] = await Promise.all([
      sb.from("store_profiles").select("name, phone").maybeSingle(),
      sb.from("store_addresses").select("*").order("is_default", { ascending: false }).order("created_at"),
    ]);
    if (prof) { setName(prof.name ?? ""); setPhone(prof.phone ?? ""); }
    setAddrs(error ? [] : (list as Address[]));
    if (error) setErr("배송지를 불러오지 못했어요. 새로고침해 주세요.");
  }, []);

  useEffect(() => { if (user) load(); }, [user, load]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(""), 2500); return () => clearTimeout(t); }, [msg]);

  if (user === undefined) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 120 }} /><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 200, marginTop: 16 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page">
      <h1 className="title">마이</h1>
      <p className="sub">주문·구독·배송지를 관리합니다.</p>
      <section className="card soon section">
        <span className="soonIcon"><Icon name="user" size={28} /></span>
        <h2 className="soonTitle">로그인하고 시작하세요</h2>
        <p className="caption" style={{ marginTop: 6 }}>이메일 인증번호나 카카오로 바로 시작할 수 있어요.</p>
        <Link href="/login?next=/my" className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인 / 회원가입</Link>
      </section>
    </main>
  );

  async function saveProfile() {
    setErr("");
    if (phone && !isPhone(phone)) { setErr("휴대폰 번호를 다시 확인해 주세요. 예) 010-1234-5678"); return; }
    const { error } = await supabaseBrowser().from("store_profiles").upsert({ user_id: user!.id, name: name.trim() || null, phone: phone || null, updated_at: new Date().toISOString() });
    if (error) { setErr("저장하지 못했어요. 다시 시도해 주세요."); return; }
    setEditing(false); setMsg("내 정보를 저장했어요");
  }
  async function setDefault(id: string) {
    const { error } = await supabaseBrowser().rpc("store_set_default_address", { p_id: id });
    if (error) { setErr("기본 배송지를 바꾸지 못했어요."); return; }
    setMsg("기본 배송지를 바꿨어요"); load();
  }
  async function remove(a: Address) {
    if (!confirm(`'${a.label}' 배송지를 삭제할까요?`)) return;
    const { error } = await supabaseBrowser().from("store_addresses").delete().eq("id", a.id);
    if (error) { setErr("삭제하지 못했어요."); return; }
    setMsg("배송지를 삭제했어요"); load();
  }
  async function logout() {
    await supabaseBrowser().auth.signOut();
    router.replace("/");
  }

  const display = name || user.user_metadata?.name || user.user_metadata?.full_name || user.email?.split("@")[0] || "회원";

  return (
    <main id="main" tabIndex={-1} className="page">
      <h1 className="title">마이</h1>
      <p className="sub">내 정보와 배송지를 관리합니다.</p>

      <div className="myGrid section">
      <div className="myAside">
      <section className="card profileCard">
        <span className="avatar" aria-hidden><Icon name="user" size={26} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b className="profileName">{display}님</b>
          <p className="caption ellipsis">{user.email ?? "카카오 계정"}</p>
          <span className="pill" style={{ marginTop: 4 }}>{loginMethod(user)} 로그인</span>
        </div>
        {!editing && <button className="btn btnGhost smallBtn" onClick={() => setEditing(true)}>수정</button>}
      </section>

      {editing && (
        <section className="card formCard" style={{ marginTop: 12 }} aria-label="내 정보 수정">
          <label className="field"><span className="label">이름</span>
            <input className="input" value={name} maxLength={20} autoComplete="name" onChange={(e) => setName(e.target.value)} placeholder="받는 분 기본 이름" /></label>
          <label className="field"><span className="label">휴대폰</span>
            <input className="input num" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} placeholder="010-1234-5678" /></label>
          <div className="btnRow">
            <button className="btn btnSecondary" onClick={() => { setEditing(false); load(); }}>취소</button>
            <button className="btn btnPrimary" onClick={saveProfile}>저장</button>
          </div>
        </section>
      )}

      <section className="section card menuList" aria-label="메뉴">
        {admin && <Link href="/admin" className="adminLink"><span>운영자 화면</span><Icon name="back" size={16} /></Link>}
        <Link href="/subscriptions"><span>구독 관리</span><Icon name="back" size={16} /></Link>
        <Link href="/orders"><span>주문 내역</span><Icon name="back" size={16} /></Link>
        <Link href="/deliveries"><span>배송 일정</span><Icon name="back" size={16} /></Link>
        <Link href="/my/coupons"><span>쿠폰</span><Icon name="back" size={16} /></Link>
        <Link href="/my/inquiries"><span>문의</span><Icon name="back" size={16} /></Link>
        <Link href="/notifications"><span>알림</span><Icon name="back" size={16} /></Link>
        <Link href="/terms"><span>이용약관</span><Icon name="back" size={16} /></Link>
        <Link href="/privacy"><span>개인정보처리방침</span><Icon name="back" size={16} /></Link>
      </section>
      <button className="btn btnGhost btnBlock" onClick={logout}>로그아웃</button>
      </div>

      <div className="myMain">
      <section className="section" aria-labelledby="addr-title">
        <div className="sectionHead"><h2 id="addr-title">배송지</h2><Link href="/my/address">+ 새 배송지</Link></div>
        {addrs === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 110 }} /> : addrs.length === 0 ? (
          <div className="card empty"><b>등록된 배송지가 없어요</b>정기배송을 받으려면 배송지를 먼저 등록해 주세요.
            <div style={{ marginTop: 14 }}><Link href="/my/address" className="btn btnPrimary">배송지 등록</Link></div></div>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {addrs.map((a) => (
              <article key={a.id} className="card addrCard">
                <div className="rowBetween">
                  <b>{a.label} {a.is_default && <span className="pill pillGreen">기본</span>}</b>
                  <span className="addrActions">
                    <Link href={`/my/address?id=${a.id}`} className="linkBtn">수정</Link>
                    <button className="linkBtn" onClick={() => remove(a)}>삭제</button>
                  </span>
                </div>
                <p style={{ marginTop: 6 }}>{a.recipient} · <span className="num">{a.phone}</span></p>
                <p className="caption">({a.zip}) {a.addr1} {a.addr2}</p>
                {a.memo && <p className="caption">요청: {a.memo}</p>}
                {!a.is_default && <button className="btn btnSecondary smallBtn" style={{ marginTop: 10 }} onClick={() => setDefault(a.id)}>기본 배송지로</button>}
              </article>
            ))}
          </div>
        )}
      </section>

      </div>
      </div>

      {err && <p className="errText" role="alert">{err}</p>}
      {msg && <div className="toast" role="status">{msg}</div>}
    </main>
  );
}
