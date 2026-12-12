"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useUser } from "@/lib/useUser";
import { type Notice, loadNotices, readAllNotices } from "@/lib/community";

const when = (s: string) => { const d = new Date(s); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export default function Page() {
  const user = useUser();
  const [list, setList] = useState<Notice[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!user) return;
    loadNotices().then(async (r) => { setList(r.list); setErr(r.error); if (r.list.some((n) => !n.read_at)) await readAllNotices(); });
  }, [user]);

  if (user === undefined) return <main id="main" tabIndex={-1} className="page"><div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 200 }} /></main>;
  if (!user) return (
    <main id="main" tabIndex={-1} className="page"><h1 className="title">알림</h1>
      <section className="card soon section"><h2 className="soonTitle">로그인하면 알림을 볼 수 있어요</h2>
        <Link href="/login?next=/notifications" className="btn btnPrimary btnBlock" style={{ marginTop: 20 }}>로그인</Link></section></main>
  );
  return (
    <main id="main" tabIndex={-1} className="page">
      <h1 className="title">알림</h1>
      <p className="sub">변경 마감 임박, 결제 예정, 출고, 주문·문의 소식을 모아 보여 줘요.</p>
      {err && <p className="errText" role="alert">{err}</p>}
      <section className="section">
        {list === null ? <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 160 }} /> : list.length === 0 ? (
          <div className="card empty"><b>새 알림이 없어요</b></div>
        ) : (
          <ul className="postList">{list.map((n) => {
            const inner = (<>
              <div className="rowBetween"><b className="ellipsis">{!n.read_at && <span className="newDot" aria-label="새 알림" />}{n.title}</b><span className="caption num">{when(n.created_at)}</span></div>
              {n.body && <p className="caption" style={{ marginTop: 4 }}>{n.body}</p>}
            </>);
            return <li key={n.id}>{n.link ? <Link href={n.link} className="card post noticeItem">{inner}</Link> : <div className="card post">{inner}</div>}</li>;
          })}</ul>
        )}
      </section>
    </main>
  );
}
