import { planStill } from "../../../shared/prompts";
import type { BeatClip, ScriptBeat } from "../../types/project";

export function clipReady(
  clip: BeatClip,
  project: { artStyle?: string; characters: { name: string; look?: string; appearance?: string }[] },
  beat: ScriptBeat,
): boolean {
  if (!clip.cast?.length || !clip.blocking?.trim()) return false;
  const plan = planStill({
    artStyle: project.artStyle || "x",
    cast: (clip.cast ?? []).map((name) => {
      const ch = project.characters.find((c) => c.name === name);
      return { name, look: ch?.look || ch?.appearance || name };
    }),
    blocking: clip.blocking || "",
    absent: (beat.characterNames ?? []).filter((n) => !(clip.cast ?? []).includes(n)),
  });
  return plan.blockers.filter((b) => b !== "artStyle 为空").length === 0;
}
