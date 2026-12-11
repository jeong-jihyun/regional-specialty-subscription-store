"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { onNoticeChange, unreadCount } from "@/lib/community";
import { useUser } from "@/lib/useUser";
import Icon from "./Icon";

export const TABS = [
  { href: "/", label: "홈", icon: "home" },
  { href: "/browse", label: "둘러보기", icon: "search" },
  { href: "/subscriptions", label: "구독", icon: "box" },
  { href: "/deliveries", label: "배송", icon: "truck" },
  { href: "/my", label: "마이", icon: "user" },
] as const;

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  return path.startsWith(href) || (href === "/browse" && path.startsWith("/products"));
}

function Bell() {
  const user = useUser();
  const path = usePathname();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!user) { setN(0); return; }
    const load = () => unreadCount().then(setN);
    load();
    return onNoticeChange(load);
  }, [user, path]);
  if (!user) return null;
  return (
    <Link href="/notifications" className="iconBtn bellBtn" aria-label={n ? `알림 ${n}개 안 읽음` : "알림"}>
      <Icon name="bell" />{n > 0 && <span className="badge num">{n > 9 ? "9+" : n}</span>}
    </Link>
  );
}

export function TopBar() {
  const path = usePathname();
  return (
    <header className="topbar">
      <div className="topbarInner">
        <Link href="/" className="brand" aria-label="산지한입 홈">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="산지한입 LOCAL HARVEST CLUB" width={372} height={128} className="brandLogo" />
        </Link>
        <nav className="desktopNav" aria-label="주 메뉴">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} aria-current={isActive(path, t.href) ? "page" : undefined}>{t.label}</Link>
          ))}
        </nav>
        <div className="topActions">
          <Link href="/browse?focus=1" className="iconBtn" aria-label="검색"><Icon name="search" /></Link>
          <Bell />
          <Link href="/cart" className="iconBtn" aria-label="장바구니"><Icon name="cart" /></Link>
        </div>
      </div>
    </header>
  );
}

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="하단 탭">
      <div className="tabbarInner">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className="tab" aria-current={isActive(path, t.href) ? "page" : undefined}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
