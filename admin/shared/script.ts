export const SCRIPT_SYSTEM_PROMPT = `你是竖屏漫剧的分场/分镜编剧。把给定的番茄小说章节改写成可拍摄的漫剧分场稿。只输出一个 JSON 对象，不要 Markdown 代码块，不要解释。

硬规则：
1. 忠于原文：人物姓名、身份、关系、台词一字不改（标点可保留原样）；不新增剧情、不删台词、不改变台词顺序。项目替换表里的字先按替换后的文本处理（例如「弔」→「用」）。
2. 分场：地点/时间/视点切换，或一个完整动作单元结束，才开新场。一场只发生在一个地点、一个连续时间。每场 4–7 个分镜；素材太密就多分一场，不要超过 8 个。
3. 一镜一事：每个分镜只拍一个动作单元或一次很短的对白交换。分镜的第一帧必须是一张能拍出来的静帧；第一帧之后的运动必须能用一句话说清。镜头内不切镜。
4. 动作行以「△」开头，只写镜头能看见/听见的：人物、动作、位置、道具、光线、景别。不写心理、不写"她想/她感到"；潜台词只通过动作、停顿、视线、物件表达。
5. 台词格式：角色（可表演的提示）：台词。提示必须可表演（压低声线、笑着、画外、隔着门）。台词逐字保留原文；长台词拆成更多分镜，不许改写或缩短。
6. 画外：画外说话 offscreen=true，cue 写「画外」；该角色不得进入 cast。直播声、手机提示音、系统音等非角色声音用 speakerKind="ambient"，同样不得进入 cast。
7. 气泡/语音厅：原文【昵称：内容】是聊天/语音厅消息。保留内容原文，去掉【】和昵称前缀；speaker 用角色表里的真名（通过 aliases 映射）。括号里的表演提示（如"托腮叹气"）不是台词，写进 cue 或 action，不要当台词。手机屏幕/公屏只写"屏幕上的气泡/公屏在滚动"，不要让画面生成文字；对白由声音承担。
8. 语速预算：中文约 3.5 字/秒。每个分镜的台词总字数（只数汉字/字母/数字，不数标点）不得超过 seconds×3.5。seconds 只能取 6/8/10/12/15（无台词的动作镜可用 4 或 6），默认 6。超了就拆镜，不许压台词。
9. cast 只列第一帧里真正看得见的人，顺序就是参考图顺序；不在画面里的人（包括画外说话者、ambient 声源）绝不能进 cast。characterNames 列本场所有有台词或入画的人。
10. blocking 用 1–2 句写清：谁在哪、朝哪、和谁相对、摄影机在哪、景别、关键道具；它是静帧提示词的骨架。motion 写第一帧之后发生什么、结束状态。
11. place、timeOfDay、scene.name/description/mood 必填；description 只写环境与光，不重复人物动作。
12. 原文覆盖：每个原文段落至少被一个分镜的 sourceParagraphs 覆盖；sourceParagraphs 用输入里的 P 编号。每场给 sourceRange=[起,止]。
13. 不要写 imagePrompt/videoPrompt，服务端会生成。
14. 输出必须是如下 JSON 结构，字段名一字不差，不要输出 schema 之外的字段：
{"schemaVersion":1,"title":"第N章 标题","beats":[{"order":1,"shotSize":"特写→中景","place":"地点","timeOfDay":"清晨","scene":{"name":"地点","description":"环境与光","mood":"氛围"},"characterNames":["人名"],"sourceRange":[1,6],"summary":"一句话摘要","clips":[{"order":1,"shotSize":"特写","cast":["画面里出现的人"],"blocking":"谁在哪、摄影机在哪","motion":"首帧之后的动作","seconds":6,"action":"△ 动作","lines":[{"speaker":"真名","speakerKind":"character","offscreen":false,"cue":"表演提示","text":"台词原文","sourceParagraphs":[2]}],"sourceParagraphs":[1,2]}]}]}
15. mode="beat" 时只输出目标场一个 beat，order 保持目标场的 order；其他场不要输出。
ambient 声音用 speakerKind="ambient", offscreen=true。lines 里的 text 必须是原文逐字。`;

export function buildScriptUserMessage(input: {
  mode: "full" | "beat";
  title: string;
  artStyle: string;
  characters: { name: string; aliases?: string[]; appearance: string; personality: string }[];
  numberedSource: string;
  targetBeat?: { order: number; currentJson: string };
  instruction?: string;
  beatSummaries?: string[];
  chunkInstruction?: string;
  firstBeatOrder?: number;
}): string {
  const chars = input.characters.map((c) =>
    `- ${c.name}（aliases: ${(c.aliases ?? []).join(", ") || "无"}；外貌：${c.appearance}；性格：${c.personality}）`).join("\n");
  const parts: string[] = [];
  parts.push(`【任务】mode=${input.mode}；把本章改写成漫剧分场稿，只输出 JSON。`);
  parts.push(`【项目】《${input.title}》`);
  if (input.artStyle) parts.push(`【画风】${input.artStyle}（仅用于 scene.description 的视觉基调）`);
  parts.push(`【人物表】\n${chars}`);
  if (input.beatSummaries?.length) parts.push(`【已有分场摘要】\n${input.beatSummaries.map((s, i) => `${i + 1}. ${s}`).join("\n")}`);
  if (input.chunkInstruction) parts.push(`【本段要求】${input.chunkInstruction}`);
  if (input.firstBeatOrder) parts.push(`【分场编号】beats[].order 从 ${input.firstBeatOrder} 起连续递增，只输出本段原文覆盖的分场。`);
  if (input.targetBeat) {
    parts.push(`【目标场】第 ${input.targetBeat.order} 场，当前内容：\n${input.targetBeat.currentJson}`);
    if (input.instruction) parts.push(`【用户要求】${input.instruction}`);
  }
  parts.push(`【原文（P 编号）】\n${input.numberedSource}`);
  return parts.join("\n\n");
}

export function numberSource(text: string): string {
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const paras = lines.filter((l) => !l.startsWith(">"));
  const body = paras.filter((l, i) => !(i === 0 && l.startsWith("#")));
  return body.map((l, i) => `P${i + 1}| ${l}`).join("\n");
}

export function extractJson(text: string): any {
  let s = text.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) s = fence[1].trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end < 0) throw new Error("no json object");
  return JSON.parse(s.slice(start, end + 1));
}

/** 按 P 编号截取原文片段，供单场分镜 LLM 使用 */
export function sliceNumberedByRange(numbered: string, range?: [number, number]): string {
  if (!range || range.length !== 2) return numbered;
  const [from, to] = range;
  if (!Number.isFinite(from) || !Number.isFinite(to)) return numbered;
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const lines = numbered.split("\n").filter((l) => l.trim());
  const picked = lines.filter((l) => {
    const m = l.match(/^P(\d+)\|/);
    if (!m) return false;
    const p = Number(m[1]);
    return p >= lo && p <= hi;
  });
  return picked.length ? picked.join("\n") : numbered;
}

export function splitNumberedSource(numbered: string, chunkSize = 28): string[] {
  const lines = numbered.split("\n").filter((l) => l.trim());
  if (lines.length <= chunkSize) return [numbered];
  const out: string[] = [];
  for (let i = 0; i < lines.length; i += chunkSize) out.push(lines.slice(i, i + chunkSize).join("\n"));
  return out;
}
