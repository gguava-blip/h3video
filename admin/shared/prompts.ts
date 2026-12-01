// Pure prompt helpers shared by server + client.

export function parseDialogue(dialogue: string): { speaker: string; cue?: string; text: string; offscreen: boolean }[] {
  const out: { speaker: string; cue?: string; text: string; offscreen: boolean }[] = [];
  for (const raw of dialogue.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    // format: 角色（提示）：台词
    const m = line.match(/^([^：:（(]+?)[（(]([^）)]*)[）)]\s*[：:]\s*(.*)$/);
    if (m) {
      const cue = m[2].trim();
      out.push({ speaker: m[1].trim(), cue, text: m[3].trim(), offscreen: /画外|O\.S\.|旁白/i.test(cue) });
    } else {
      // fallback: 角色：台词
      const m2 = line.match(/^([^：:]+?)\s*[：:]\s*(.*)$/);
      if (m2) out.push({ speaker: m2[1].trim(), text: m2[2].trim(), offscreen: false });
    }
  }
  return out;
}

export function stripPunct(s: string): string {
  return s.replace(/[\s\p{P}\p{S}]/gu, "");
}

export function suggestSeconds(dialogue: string, hasMotion = true): { seconds: number; tooLong: boolean; chars: number } {
  const lines = parseDialogue(dialogue);
  const chars = lines.reduce((n, l) => n + stripPunct(l.text).length, 0);
  const need = Math.ceil(chars / 3.5) + (lines.length > 0 ? 1 : 0);
  const opts = hasMotion && lines.length === 0 ? [4, 6, 8, 10, 12, 15] : [6, 8, 10, 12, 15];
  let seconds = opts[opts.length - 1];
  for (const o of opts) { if (o >= need) { seconds = o; break; } }
  const tooLong = need > 15;
  if (tooLong) seconds = 15;
  if (lines.length === 0) seconds = Math.max(4, Math.min(seconds, 6));
  return { seconds, tooLong, chars };
}

export function planSheet(input: { artStyle: string; name: string; appearance: string; look?: string; hasFace: boolean }): { prompt: string; blockers: string[] } {
  const blockers: string[] = [];
  if (!input.artStyle.trim()) blockers.push("artStyle 为空");
  const base = input.artStyle.trim();
  const faceRule = input.hasFace
    ? "Copy ONLY the face and hairstyle from the reference photo: same eyes, eyelids, nose, lips, jaw and skin tone. Do NOT copy the background, clothing, pose or props from the photo."
    : `Face described in words: ${input.appearance}.`;
  const prompt = `${base}. Character reference sheet of ${input.name}. ${faceRule} Horizontal layout on a plain light-gray studio background, no text, no labels, no watermark, no frame. Panel 1 is a LARGE head-and-shoulders close-up facing the camera, sharp facial detail. Panels 2, 3 and 4 are full-body front view, side view and back view. Costume on body views: ${input.appearance}. Same face and same hairstyle in every panel. ${input.look ? "Visual tag: " + input.look + "." : ""}`;
  return { prompt, blockers };
}

export function planStill(input: {
  artStyle: string;
  cast: { name: string; look: string }[];
  blocking: string;
  absent: string[];
  fixNote?: string;
  currentStill?: string;
}): { prompt: string; blockers: string[] } {
  const blockers: string[] = [];
  if (!input.artStyle.trim()) blockers.push("artStyle 为空");
  if (input.cast.length === 0) blockers.push("出镜人为空");
  if (!input.blocking.trim()) blockers.push("站位为空");
  const base = input.artStyle.trim();
  const n = input.cast.length;
  const castLines = input.cast.map((c, i) => `<IMAGE_${i}> ${c.name}: ${c.look}.`).join(" ");
  const absentLine = input.absent.length ? `画面里不要出现：${input.absent.join("、")}。` : "";
  if (input.fixNote && input.currentStill) {
    const prompt = `${base}. 修改 <IMAGE_0>（当前场景图），其余的人、衣服、站位保持不变，只改这一点：${input.fixNote}。参考图 <IMAGE_1..> 是各人设定图：${castLines} ${absentLine}`;
    return { prompt, blockers };
  }
  const prompt = `${base}. 恰好 ${n} 人，不要第 ${n + 1} 人，不要重复任何人。${castLines} ${input.blocking} ${absentLine}`;
  return { prompt, blockers };
}

export function planVideo(input: {
  artStyle: string;
  cast: { name: string; look: string }[];
  blocking: string;
  motion: string;
  dialogue: string;
  seconds: number;
}): { prompt: string; blockers: string[] } {
  const blockers: string[] = [];
  if (!input.artStyle.trim()) blockers.push("artStyle 为空");
  if (input.cast.length === 0) blockers.push("出镜人为空");
  const base = input.artStyle.trim();
  const castLines = input.cast.map((c) => `${c.name}（${c.look}）`).join("、");
  const lines = parseDialogue(input.dialogue);
  const speech = lines.map((l) => {
    const who = l.offscreen ? `画外传来${l.speaker}的声音，本人不出镜：「${l.text}」` : `${l.speaker}说完整这句：「${l.text}」`;
    return who;
  }).join("。");
  const prompt = `${base}。锁住首帧的人、衣服、站位，不要换脸、换衣、把人挪成同一排。中文普通话，把每句台词念完整。不要字幕，不要画面文字。出镜人：${castLines}。${input.blocking} ${input.motion} ${speech}`;
  return { prompt, blockers };
}
