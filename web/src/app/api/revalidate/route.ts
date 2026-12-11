import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

// 운영자가 상품을 고친 뒤 상품 화면을 바로 새로 만들게 한다 (운영자만)
export async function POST() {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("store_is_admin");
  if (data !== true) return NextResponse.json({ ok: false }, { status: 403 });
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
