import { Suspense } from "react";
import AddressForm from "./AddressForm";
export const metadata = { title: "배송지 | 산지한입" };
export default function Page() { return <Suspense><AddressForm /></Suspense>; }
