import { NextResponse } from "next/server";

// 네이버 사용자 정보를 Supabase 사용자 정의 공급자(custom:naver)가 읽는 표준 모양으로 바꿔 준다.
// Supabase Auth가 네이버 access token을 Authorization 헤더로 보내면, 네이버에 그대로 물어보고
// { sub, email, email_verified, name, picture } 만 돌려준다. 아무것도 저장하지 않는다.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!/^Bearer\s+\S+$/i.test(auth)) return NextResponse.json({ error: "missing_token" }, { status: 401 });
  const r = await fetch("https://openapi.naver.com/v1/nid/me", { headers: { Authorization: auth }, cache: "no-store" });
  const j = (await r.json().catch(() => null)) as { resultcode?: string; response?: Record<string, string> } | null;
  const u = j?.response;
  if (!r.ok || j?.resultcode !== "00" || !u?.id) return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  return NextResponse.json({
    sub: u.id,
    email: u.email ?? null,
    // 네이버 이메일은 다른 계정과 자동 연결하지 않도록 "확인 안 됨"으로 넘긴다 (같은 이메일로 남의 계정에 붙는 것 방지)
    email_verified: false,
    name: u.name ?? u.nickname ?? null,
    nickname: u.nickname ?? null,
    picture: u.profile_image ?? null,
  }, { headers: { "Cache-Control": "no-store" } });
}
