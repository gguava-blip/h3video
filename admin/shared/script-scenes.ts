/** 剧本阶段：原文 → 分场（无分镜 clips） */

export const SCENE_SCRIPT_SYSTEM_PROMPT = `你是竖屏漫剧的剧本编辑。把给定小说章节改写成「分场剧本」：只分场，不写分镜。只输出一个 JSON 对象，不要 Markdown 代码块，不要解释。

硬规则：
1. 忠于原文：人物姓名、台词一字不改；不新增剧情、不删台词、不改变台词顺序。
2. 分场：地点/时间/视点切换，或一个完整戏剧单元结束，才开新场。一场是一个连续时空里的戏。
3. 每场必须有 title（分场标题，简短能概括本场，如「语音厅·试探」）和 content（分场内容）：
   - content 写可拍的画面、动作、环境、台词；台词用「角色（提示）：台词」；动作行可用「△」开头。
   - content 内台词必须逐字来自原文；不要拆成镜号，不要写 blocking/cast/seconds。
4. 可选字段：place、timeOfDay、characterNames、sourceRange=[P起,P止]。
5. beats 里不要输出 clips 字段，也不要输出分镜数组。
6. 每个原文段落 P 编号至少被一个场的 sourceRange 覆盖。
7. 输出 JSON 结构（字段名一字不差）：
{"schemaVersion":1,"title":"第N章 标题","beats":[{"order":1,"title":"分场标题","content":"分场正文…","place":"地点","timeOfDay":"时间","characterNames":["人名"],"sourceRange":[1,8]}]}`;

export function buildSceneScriptUserMessage(input: {
  title: string;
  artStyle: string;
  storyBackground?: string;
  era?: string;
  characters: { name: string; aliases?: string[]; appearance: string; personality: string }[];
  numberedSource: string;
  beatSummaries?: string[];
  chunkInstruction?: string;
  firstBeatOrder?: number;
}): string {
  const chars = input.characters
    .map((c) => `- ${c.name}（aliases: ${(c.aliases ?? []).join(",") || "无"}；外貌：${c.appearance}；性格：${c.personality}）`)
    .join("\n");
  const parts: string[] = [];
  parts.push("【任务】把本章改写成漫剧分场剧本（仅分场 title+content，不要分镜 clips）。只输出 JSON。");
  parts.push(`【章节】${input.title}`);
  if (input.era?.trim()) parts.push(`【时代】${input.era.trim()}`);
  if (input.storyBackground?.trim()) parts.push(`【故事背景】\n${input.storyBackground.trim()}`);
  if (input.artStyle) parts.push(`【画风】${input.artStyle}（仅影响 content 中对光影/质感的描述用词，不改变分场结构）`);
  parts.push(`【人物表】\n${chars}`);
  if (input.beatSummaries?.length) {
    parts.push(`【已有分场摘要】\n${input.beatSummaries.map((s, i) => `${i + 1}. ${s}`).join("\n")}`);
  }
  if (input.chunkInstruction) parts.push(`【本段要求】${input.chunkInstruction}`);
  if (input.firstBeatOrder) {
    parts.push(`【分场编号】beats[].order 从 ${input.firstBeatOrder} 起连续递增。`);
  }
  parts.push(`【原文（P 编号）】\n${input.numberedSource}`);
  return parts.join("\n\n");
}
