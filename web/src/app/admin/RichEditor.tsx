"use client";
import { useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { uploadImage } from "@/lib/admin";

// 생산자 소개용 위지윅: 굵게·기울임·소제목·목록·인용·사진(버튼/붙여넣기/끌어놓기)
export default function RichEditor({ value, onChange, imageKey }: { value: string; onChange: (html: string) => void; imageKey: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function addImages(editor: Editor, files: File[]) {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return false;
    setBusy(true); setErr("");
    for (const f of imgs) {
      const r = await uploadImage("producers", `${imageKey}-story`, f);
      if (r.error) { setErr(r.error); break; }
      editor.chain().focus().setImage({ src: r.url!, alt: "" }).createParagraphNear().run();
    }
    setBusy(false);
    return true;
  }

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ heading: { levels: [3, 4] }, codeBlock: false, code: false, horizontalRule: false, link: { openOnClick: false, autolink: true } }),
      Img.configure({ allowBase64: false, resize: { enabled: true, directions: ["bottom-right", "bottom-left"], minWidth: 80, minHeight: 40, alwaysPreserveAspectRatio: true } }),
    ],
    content: toHtml(value),
    editorProps: {
      attributes: { class: "richText richEdit", "aria-label": "생산자 소개" },
      handlePaste: (_view, e) => {
        const files = Array.from(e.clipboardData?.files ?? []);
        if (files.some((f) => f.type.startsWith("image/")) && editor) { e.preventDefault(); addImages(editor, files); return true; }
        return false;
      },
      handleDrop: (_view, e) => {
        const files = Array.from((e as DragEvent).dataTransfer?.files ?? []);
        if (files.some((f) => f.type.startsWith("image/")) && editor) { e.preventDefault(); addImages(editor, files); return true; }
        return false;
      },
    },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });

  if (!editor) return <div className="skeleton" role="status" aria-label="불러오는 중" style={{ height: 160 }} />;
  const B = ({ on, label, run, children }: { on?: boolean; label: string; run: () => void; children: React.ReactNode }) => (
    <button type="button" className={`rtBtn${on ? " on" : ""}`} aria-label={label} aria-pressed={!!on} title={label} onMouseDown={(e) => e.preventDefault()} onClick={run}>{children}</button>
  );
  return (
    <div className="rtWrap">
      <div className="rtBar" role="toolbar" aria-label="글꼴 도구">
        <B label="굵게" on={editor.isActive("bold")} run={() => editor.chain().focus().toggleBold().run()}><b>B</b></B>
        <B label="기울임" on={editor.isActive("italic")} run={() => editor.chain().focus().toggleItalic().run()}><i>I</i></B>
        <B label="밑줄" on={editor.isActive("underline")} run={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></B>
        <span className="rtSep" />
        <B label="소제목" on={editor.isActive("heading", { level: 3 })} run={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>소제목</B>
        <B label="글머리 목록" on={editor.isActive("bulletList")} run={() => editor.chain().focus().toggleBulletList().run()}>• 목록</B>
        <B label="번호 목록" on={editor.isActive("orderedList")} run={() => editor.chain().focus().toggleOrderedList().run()}>1. 목록</B>
        <B label="인용" on={editor.isActive("blockquote")} run={() => editor.chain().focus().toggleBlockquote().run()}>인용</B>
        <span className="rtSep" />
        <label className={`rtBtn rtPhoto${busy ? " busy" : ""}`} title="사진 넣기">
          {busy ? "올리는 중…" : "사진 넣기"}
          <input type="file" accept="image/*" multiple hidden disabled={busy} onChange={(e) => { addImages(editor, Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        </label>
        {editor.isActive("image") && (<>
          <span className="rtSep" />
          <B label="사진 작게" run={() => sizeImg(editor, 0.33)}>작게</B>
          <B label="사진 중간" run={() => sizeImg(editor, 0.5)}>중간</B>
          <B label="사진 크게" run={() => sizeImg(editor, 0.75)}>크게</B>
          <B label="사진 꽉 차게" run={() => sizeImg(editor, 1)}>꽉 차게</B>
          <span className="rtSep" />
          {(["left", "center", "right"] as const).map((a) => (
            <B key={a} label={`사진 ${AL[a]} 정렬`} on={(editor.getAttributes("image").align ?? "left") === a} run={() => editor.chain().focus().updateAttributes("image", { align: a === "left" ? null : a }).run()}>{AL[a]}</B>
          ))}
        </>)}
        <span className="rtSep" />
        <B label="되돌리기" run={() => editor.chain().focus().undo().run()}>↶</B>
        <B label="다시 하기" run={() => editor.chain().focus().redo().run()}>↷</B>
      </div>
      <EditorContent editor={editor} />
      <p className="caption" style={{ marginTop: 4 }}>사진은 버튼으로 넣거나, 복사해서 붙여 넣거나, 끌어다 놓으면 돼요. 사진을 누르면 크기(작게·중간·크게·꽉 차게)와 정렬(왼쪽·가운데·오른쪽) 버튼이 나오고, 사진 아래 모서리를 끌어도 크기가 바뀌어요. 지우기(Backspace)로 뺄 수 있어요.</p>
      {err && <p className="errText" role="alert">{err}</p>}
    </div>
  );
}

// 사진 정렬(왼쪽은 기본이라 저장하지 않음) → <img data-align="center|right">
const AL = { left: "왼쪽", center: "가운데", right: "오른쪽" } as const;
const Img = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: null,
        parseHTML: (el: HTMLElement) => { const a = el.getAttribute("data-align"); return a === "center" || a === "right" ? a : null; },
        renderHTML: (attrs: { align?: string | null }) => (attrs.align ? { "data-align": attrs.align } : {}),
      },
    };
  },
});

// 선택한 사진 너비를 글 상자 너비의 비율로 바꾼다(꽉 차게는 너비 지정 없음)
function sizeImg(editor: Editor, ratio: number) {
  const box = editor.view.dom.clientWidth - 28;
  const width = ratio >= 1 ? null : Math.max(80, Math.round(box * ratio));
  editor.chain().focus().updateAttributes("image", { width, height: null }).run();
}

// 예전 글자만 있던 소개도 문단으로 바꿔서 연다
function toHtml(v: string) {
  if (!v) return "";
  if (/<\/?(p|h[1-6]|ul|ol|li|strong|em|img|blockquote|br)\b/i.test(v)) return v;
  return v.split(/\n{2,}/).map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`).join("");
}
