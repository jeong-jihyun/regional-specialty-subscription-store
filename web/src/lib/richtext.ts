import "server-only";
import sanitizeHtml from "sanitize-html";

// 생산자 소개(위지윅)를 손님 화면에 보여 줄 때 허용된 태그만 남긴다. 사진은 우리 저장소·사이트 사진만.
const SUPA = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
const isHtml = (s: string) => /<\/?(p|h[1-6]|ul|ol|li|strong|em|img|blockquote|br)\b/i.test(s);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function storyHtml(story: string | null | undefined) {
  const s = (story ?? "").trim();
  if (!s) return "";
  if (!isHtml(s)) return s.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  return sanitizeHtml(s, {
    allowedTags: ["p", "br", "strong", "em", "u", "s", "h3", "h4", "ul", "ol", "li", "blockquote", "img", "a"],
    allowedAttributes: { img: ["src", "alt", "width", "data-align"], a: ["href", "target", "rel"] },
    allowedSchemes: ["https"],
    exclusiveFilter: (f) => f.tag === "img" && !(f.attribs.src?.startsWith(`${SUPA}/storage/v1/object/public/store-images/`) || f.attribs.src?.startsWith("/images/")),
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }),
      img: (tag, attribs) => ({ tagName: "img", attribs: { src: attribs.src, alt: attribs.alt ?? "", loading: "lazy", ...(/^\d{2,4}$/.test(attribs.width ?? "") ? { width: attribs.width } : {}), ...(attribs["data-align"] === "center" || attribs["data-align"] === "right" ? { "data-align": attribs["data-align"] } : {}) } }),
    },
  });
}

/** 홈 화면 카드처럼 짧게 보여 줄 때: 글자만 */
export function storyText(story: string | null | undefined, max = 90) {
  const t = sanitizeHtml(story ?? "", { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}
