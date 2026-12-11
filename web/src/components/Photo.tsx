import Image from "next/image";
import photos from "@/lib/photos.json";

const MAP = photos as Record<string, string>;
export const photoOf = (key: string) => MAP[key];

/** 사진이 있으면 사진, 없으면 이모지+색 배경. AI 연출 컷 표시는 showNote로. */
export default function Photo({ k, emoji, alt, sizes, className, showNote, priority, src: uploaded }: {
  k: string; emoji: string; alt: string; sizes: string; className: string; showNote?: boolean; priority?: boolean; src?: string;
}) {
  const src = uploaded || MAP[k];
  if (!src) return <span role="img" aria-label={alt}>{emoji}</span>;
  return (
    <>
      <Image src={src} alt={alt} fill sizes={sizes} className={className} priority={priority} unoptimized={!!uploaded} />
      {showNote && <span className="photoNote">이미지는 연출 컷</span>}
    </>
  );
}
