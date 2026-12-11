import { getCatalog } from "@/lib/data";
import Admin from "./Admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "운영자 화면 | 산지한입", robots: { index: false } };

export default async function Page() {
  const c = await getCatalog();
  return <Admin
    regions={c.regions.map((r) => ({ id: r.id, name: r.name }))}
    categories={c.categories.map((x) => ({ id: x.id, name: x.name }))}
    producers={c.producers.map((p) => ({ id: p.id, name: p.name, regionId: p.regionId }))}
  />;
}
