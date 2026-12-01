#!/usr/bin/env bun
/**
 * 从 reader 页 __INITIAL_STATE__ 取章节 HTML，用番茄自定义字体 cmap 解混淆
 */
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import opentype from "opentype.js";

const CHAPTER_ID = process.env.CHAPTER_ID ?? "7410239839955583513";
const OUT = join(import.meta.dir, "../assets/fanqie-voice-hall/ch01");

async function fetchChapterHtml() {
  const url = `https://fanqienovel.com/reader/${CHAPTER_ID}`;
  const html = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
  }).then((r) => r.text());
  const m = html.match(/window\.__INITIAL_STATE__=({.*?});\s*</s);
  if (!m) throw new Error("no __INITIAL_STATE__");
  const state = JSON.parse(m[1]);
  const cd = state?.reader?.chapterData;
  if (!cd?.content) throw new Error("no chapterData.content");
  const css = state?.common?.css ?? "";
  const woff = css.match(
    /url\((https:[^)]+\.(?:woff2|woff))\)/,
  )?.[1];
  return {
    title: cd.title as string,
    contentHtml: cd.content as string,
    fontUrl: woff,
    meta: { author: cd.author, words: cd.chapterWordNumber },
  };
}

function buildDecodeMap(font: opentype.Font) {
  const map = new Map<string, string>();
  const glyphs = font.glyphs.glyphs;
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    if (!g) continue;
    const uni = g.unicode;
    if (uni == null) continue;
    // 番茄：字形名或索引常与真实字对应；优先用 glyph 的真实 unicode（部分字保留明文）
    const key = String.fromCodePoint(uni);
    map.set(key, key);
  }
  // fanqie: 混淆码点在 PUA/私用区，字体 cmap 把 codepoint -> glyph index
  // charToGlyph(混淆) -> glyph.name 有时是 'uniXXXX' 或明文字形
  for (const g of glyphs) {
    if (!g) continue;
    if (g.unicode != null && g.unicode >= 0xe000) {
      const obf = String.fromCodePoint(g.unicode);
      // 尝试用 path 索引推断：许多解码器用 glyph index 对齐 GBK 表
      continue;
    }
  }

  const decoders: string[] = [];
  const allChars = new Set<string>();
  return { map, decoders: (text: string) => text };
}

/** 番茄常见解码：按字体 charToGlyph 的 unicode 再映射（字节番茄 fontTools 思路简化） */
function decodeWithFont(font: opentype.Font, text: string) {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x10000 && (cp < 0xe000 || cp > 0xf8ff)) {
      out += ch;
      continue;
    }
    const glyph = font.charToGlyph(ch);
    const u = glyph.unicode;
    if (u != null && u < 0xe000) {
      out += String.fromCodePoint(u);
    } else if (glyph.name && /^uni([0-9A-Fa-f]{4})$/.test(glyph.name)) {
      out += String.fromCodePoint(parseInt(glyph.name.slice(3), 16));
    } else {
      // 索引表：ASCII 连续区 + 中文常用（番茄 v173 映射）
      const idx = glyph.index;
      const FANQIE_TABLE = buildFanqieTable(font);
      out += FANQIE_TABLE[idx] ?? ch;
    }
  }
  return out;
}

function buildFanqieTable(font: opentype.Font): Record<number, string> {
  const table: Record<number, string> = {};
  const glyphs = font.glyphs.glyphs;
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    if (!g) continue;
    if (g.unicode != null && g.unicode < 0x2e80) {
      table[i] = String.fromCodePoint(g.unicode);
    }
  }
  return table;
}

function htmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<p>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const { title, contentHtml, fontUrl, meta } = await fetchChapterHtml();
  writeFileSync(join(OUT, "ch01-from-html-obfuscated.txt"), htmlToText(contentHtml), "utf8");

  if (!fontUrl) throw new Error("no font url");
  const buf = await fetch(fontUrl).then((r) => r.arrayBuffer());
  const font = opentype.parse(buf);
  const raw = htmlToText(contentHtml);
  const decoded = decodeWithFont(font, raw);

  writeFileSync(
    join(OUT, "ch01-from-html-decoded.md"),
    `# ${title}\n\n> 来源：__INITIAL_STATE__.reader.chapterData（字体 ${fontUrl.split("/").pop()}）\n> 字数：${meta.words} · 作者：${meta.author}\n\n${decoded}`,
    "utf8",
  );

  const gaonian = decoded.match(/这个.{1,4}对你还贼心不死/);
  console.log("name line:", gaonian?.[0]);
  console.log("written", join(OUT, "ch01-from-html-decoded.md"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
