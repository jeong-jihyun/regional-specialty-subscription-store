import Link from "next/link";
import Photo from "./Photo";
import { CYCLE_LABEL, Product, Region, won, inSeason } from "@/lib/catalog";

export default function ProductCard({ p, month, region: r }: { p: Product; month: number; region: Region }) {
  const season = inSeason(p, month) && p.seasonMonths.length < 12;
  return (
    <Link href={`/products/${p.id}`} className="card pCard" data-testid="product-card">
      <div className={`pPhoto tone-${p.tone}`}>
        <Photo k={p.id} src={p.image} emoji={p.emoji} alt={p.name} className="cover" sizes="(min-width:1024px) 25vw, (min-width:768px) 33vw, 50vw" />
        {p.stock !== undefined && p.stock <= 0 ? <span className="pBadge pBadgeOut">품절</span> : season && <span className="pBadge">지금 제철</span>}
      </div>
      <div className="pInfo">
        <span className="pTag">{r.en} · {r.name}</span>
        <span className="pName">{p.name}</span>
        <span className="pDesc">{p.weight}</span>
        <span className="pPrice num">{won(p.price)} <small>/ 1회</small></span>
        <span className="pShip">{p.cycles.map((c) => CYCLE_LABEL[c]).join(" · ")} · 배송비 {p.shippingFee ? won(p.shippingFee) : "조건부 무료"}</span>
      </div>
    </Link>
  );
}
