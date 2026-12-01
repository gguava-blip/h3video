#!/usr/bin/env bun
/**
 * Ch1: Grok OCR → 漫剧剧本 → Grok Imagine 人物三视图 + 场景
 */
import { mkdirSync, writeFileSync, readFileSync } from "fs";
import { join } from "path";

const MAGPIE = process.env.MAGPIE_BASE ?? "http://127.0.0.1:3425";
const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "assets/fanqie-voice-hall/ch01");
const STITCHED = join(ROOT, "fanqie-ch1-full-stitched.png");
const CHAT_MODEL = process.env.GROK_CHAT_MODEL ?? "grok/grok-4.7";
const IMG_MODEL = process.env.GROK_IMG_MODEL ?? "grok/grok-imagine-image";

async function chat(
  messages: { role: string; content: string | unknown[] }[],
  maxTokens = 16000,
) {
  const r = await fetch(`${MAGPIE}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: CHAT_MODEL,
      messages,
      max_tokens: maxTokens,
      temperature: 0.3,
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  const text = j.choices?.[0]?.message?.content;
  if (!text) throw new Error("empty chat response");
  return text as string;
}

async function genImage(prompt: string, file: string) {
  const r = await fetch(`${MAGPIE}/v1/images/generations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt,
      model: IMG_MODEL,
      n: 1,
      size: "1536x1024",
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  const b64 = j.data?.[0]?.b64_json;
  if (!b64) throw new Error("no b64_json");
  writeFileSync(file, Buffer.from(b64, "base64"));
  console.log("image", file);
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  mkdirSync(join(OUT, "characters"), { recursive: true });
  mkdirSync(join(OUT, "scenes"), { recursive: true });

  const b64 = readFileSync(STITCHED).toString("base64");
  const ocrPrompt = `这是番茄小说《【语音厅】震惊！主播竟是这种人》第1章「兼职」的阅读页长截图。
请完整 OCR 出全部简体中文正文（含括注、聊天ID、对话），按原文段落换行输出。
不要摘要、不要改编，不要遗漏章末「行吧，那就去试试。」。
输出纯文本，最前面一行写：# 第1章 兼职`;

  console.log("Grok OCR...");
  const rawText = await chat([
    {
      role: "user",
      content: [
        { type: "text", text: ocrPrompt },
        {
          type: "image_url",
          image_url: { url: `data:image/png;base64,${b64}` },
        },
      ],
    },
  ]);
  writeFileSync(join(OUT, "ch01-source-text.md"), rawText, "utf8");

  const scriptPrompt = `你是漫剧编剧。根据下面小说第1章正文，写成竖屏短剧分场剧本（约6–8场，单集3–4分钟体量）。

要求：
- 格式：场号 | 景别建议 | 场景 | 人物 | 画面/动作 | 台词/旁白/O.S.
- 保留「语音厅」「闺蜜犯贱」「脚伤拐杖」「邻居送汤」「早餐」「沙发刷语音厅」「兼职主播」主线
- 聊天内容改为画面上「手机气泡」或画外语音厅声线标注（声线注明：靳虞·压低声/气泡音）
- 末尾加「人物小传」与「本集场景清单」各一节
- 仅输出 Markdown

---
${rawText}`;

  console.log("Grok 漫剧剧本...");
  const script = await chat([{ role: "user", content: scriptPrompt }], 12000);
  writeFileSync(join(OUT, "ch01-manju-script.md"), script, "utf8");

  const designPrompt = `根据下面漫剧剧本，输出两段 JSON（不要 markdown 代码围栏外的废话）：

1) "imageJobs": 数组，每项 { "id": "", "kind": "character_turnaround"|"scene", "filename": "", "prompt_en": "" }
   - 主要人物靳虞、奚明蕊 各一张 character_turnaround：同一角色正面/侧面/背面三视图排版在一张图，现代中国青春喜剧漫剧风，白底角色设定图
   - 场景至少4张 scene：卧室清晨、玄关拒汤、电梯口揪猫、客厅沙发语音厅
   - prompt_en 用英文，写实插画/动画设定表风格，细节具体

2) "style_anchor": 一句英文全局风格锚点

剧本：
${script.slice(0, 12000)}`;

  console.log("Grok 出图提示词...");
  const designRaw = await chat([{ role: "user", content: designPrompt }], 8000);
  writeFileSync(join(OUT, "ch01-image-brief.txt"), designRaw, "utf8");

  let jobs: { id: string; kind: string; filename: string; prompt_en: string }[] =
    [];
  let styleAnchor = "modern Chinese webtoon, soft daylight, clean line art";
  try {
    const jsonMatch = designRaw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      jobs = parsed.imageJobs ?? [];
      styleAnchor = parsed.style_anchor ?? styleAnchor;
    }
  } catch {
    console.warn("JSON parse failed, using fallback jobs");
  }

  if (jobs.length === 0) {
    jobs = [
      {
        id: "jinyu",
        kind: "character_turnaround",
        filename: "characters/jinyu-turnaround.jpg",
        prompt_en:
          "Character reference sheet, one young Chinese woman early 20s, short messy hair, casual pajamas, leg cast and crutch, three views front side back on white background, anime manhua style",
      },
      {
        id: "ximingrui",
        kind: "character_turnaround",
        filename: "characters/ximingrui-turnaround.jpg",
        prompt_en:
          "Character reference sheet, young Chinese woman best friend, sporty casual home wear, holding phone, three views front side back white background, anime manhua comedy style",
      },
      {
        id: "bedroom",
        kind: "scene",
        filename: "scenes/bedroom-morning.jpg",
        prompt_en:
          "Sunlit urban apartment bedroom morning, unmade bed, phone buzzing on pillow, cozy realistic manhua background",
      },
      {
        id: "doorway",
        kind: "scene",
        filename: "scenes/doorway-soup.jpg",
        prompt_en:
          "Apartment entryway open door, tall neighbor boy holding thermal soup container, woman on crutch at door, warm comedy tone",
      },
      {
        id: "living",
        kind: "scene",
        filename: "scenes/living-voicehall.jpg",
        prompt_en:
          "Living room sofa two girls lounging scrolling phones, faint neon voice chat UI glow, modern Chinese apartment",
      },
    ];
  }

  for (const job of jobs) {
    const fullPrompt = `${styleAnchor}. ${job.prompt_en}`;
    const path = join(OUT, job.filename);
    mkdirSync(join(path, ".."), { recursive: true });
    console.log("Imagine:", job.id);
    await genImage(fullPrompt, path);
    await new Promise((r) => setTimeout(r, 1500));
  }

  console.log("done →", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
