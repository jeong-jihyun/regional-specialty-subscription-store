import { productsLite } from "@/lib/productsLite";
import Checkout from "./Checkout";

export const dynamic = "force-dynamic";
export const metadata = { title: "주문하기 | 산지한입", robots: { index: false } };
export default async function Page() { return <Checkout products={await productsLite()} />; }
