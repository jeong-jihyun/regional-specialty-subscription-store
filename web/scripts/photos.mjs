// public/images 안의 사진 목록을 src/lib/photos.json 으로 만든다 (빌드 전에 자동 실행)
import { readdirSync, writeFileSync } from "node:fs";
const files = readdirSync(new URL("../public/images", import.meta.url)).filter((f) => /\.(webp|jpg|jpeg|png)$/i.test(f));
const map = Object.fromEntries(files.map((f) => [f.replace(/\.[^.]+$/, ""), `/images/${f}`]));
writeFileSync(new URL("../src/lib/photos.json", import.meta.url), JSON.stringify(map, null, 2) + "\n");
console.log(`photos: ${files.length}개`);
