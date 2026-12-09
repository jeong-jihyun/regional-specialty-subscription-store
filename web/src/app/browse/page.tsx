import { Suspense } from "react";
import Browse from "./Browse";
import { kstMonth } from "@/lib/time";

export const revalidate = 3600;

export default function Page() {
  return (
    <Suspense fallback={<main className="page"><h1 className="title">산지 둘러보기</h1></main>}>
      <Browse month={kstMonth()} />
    </Suspense>
  );
}
