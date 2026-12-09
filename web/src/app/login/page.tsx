import { Suspense } from "react";
import Login from "./Login";
export const metadata = { title: "로그인 | 산지한입" };
export default function Page() {
  return <Suspense><Login /></Suspense>;
}
