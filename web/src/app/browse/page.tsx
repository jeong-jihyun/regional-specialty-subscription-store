import { Suspense } from "react";
import Browse from "./Browse";
import { kstMonth } from "@/lib/time";
import { getCatalog } from "@/lib/data";

export const revalidate = 300;

export default async function Page() {
  const catalog = await getCatalog();
  return (
    <Suspense fallback={<main id="main" tabIndex={-1} className="page"><h1 className="title">산지 둘러보기</h1></main>}>
      <Browse month={kstMonth()} catalog={catalog} />
    </Suspense>
  );
}
