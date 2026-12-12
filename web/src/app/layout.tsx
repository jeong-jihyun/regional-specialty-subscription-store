import type { Metadata, Viewport } from "next";
import "./globals.css";
import Link from "next/link";
import { TabBar, TopBar } from "@/components/Nav";

export const metadata: Metadata = {
  title: "산지한입 | 지역 특산물 정기배송",
  description: "산지에서 바로 보내는 제철 특산물 정기구독",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#24513d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>
        <a href="#main" className="skipLink">본문 바로가기</a>
        <div className="app">
          <TopBar />
          {children}
          <footer className="legalLinks legalFoot"><span>산지한입 · 운영 정지현</span><Link href="/terms">이용약관</Link><Link href="/privacy"><b>개인정보처리방침</b></Link></footer>
          <TabBar />
        </div>
      </body>
    </html>
  );
}
