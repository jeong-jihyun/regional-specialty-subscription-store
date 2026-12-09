import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** 로그인 쿠키를 읽고 쓰는 서버용 클라이언트 (카카오 로그인 돌아오는 곳에서 사용) */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* 서버 컴포넌트에서는 무시 */ } },
    },
  });
}
