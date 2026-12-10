import { productsLite } from "@/lib/productsLite";
import Cart from "./Cart";

export const dynamic = "force-dynamic";
export const metadata = { title: "장바구니 | 산지한입" };
export default async function Page() { return <Cart products={await productsLite()} />; }
