import { getCatalog } from "@/lib/data";
import Manage, { type ProductLite } from "./Manage";

export const dynamic = "force-dynamic";
export const metadata = { title: "구독 관리 | 산지한입", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getCatalog();
  const products: Record<string, ProductLite> = {};
  for (const p of c.products) products[p.id] = { id: p.id, name: p.name, weight: p.weight, price: p.price, shippingFee: p.shippingFee, cycles: p.cycles };
  return <Manage id={id} products={products} />;
}
