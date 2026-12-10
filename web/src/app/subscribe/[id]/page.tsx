import { notFound } from "next/navigation";
import { productOf, type Cycle } from "@/lib/catalog";
import { getCatalog } from "@/lib/data";
import Flow from "./Flow";

export const dynamic = "force-dynamic";
export const metadata = { title: "구독 신청 | 산지한입", robots: { index: false } };

export default async function SubscribePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cycle?: string }> }) {
  const c = await getCatalog();
  const p = productOf(c, (await params).id);
  if (!p) notFound();
  const want = (await searchParams).cycle as Cycle | undefined;
  const cycle = want && p.cycles.includes(want) ? want : p.cycles[0];
  return <Flow p={p} initialCycle={cycle} />;
}
