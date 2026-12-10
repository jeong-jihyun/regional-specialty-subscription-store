import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

// 간편 로그인(카카오·네이버·구글) 후 돌아오는 곳: 받은 code를 로그인 세션으로 바꾼다
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const n = searchParams.get("next") ?? "/my";
  const next = n.startsWith("/") && !n.startsWith("//") ? n : "/my";
  if (code) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/login?error=social&next=${encodeURIComponent(next)}`);
}
