import { join } from "node:path";
import { existsSync, copyFileSync } from "node:fs";
import { PROJECTS_DIR } from "./config";
import type { Project, Character, Episode, ScriptBeat, BeatClip } from "../shared/project";
import { backfillBeatSceneFields } from "../shared/beat-scene";

const DEFAULT_REPLACEMENTS: Record<string, string> = { "弔": "用" };

function parseFaceRefs(notes: string): string[] {
  const out: string[] = [];
  const re = /assets\/studio\/(?:images|uploads)\/[^\s"'<>]+?\.(?:jpg|jpeg|png)/gi;
  for (const m of notes.matchAll(re)) out.push(m[0]);
  return [...new Set(out)];
}

function firstSentence(s: string): string {
  const t = (s || "").trim();
  const cut = t.search(/[。！？\n]/);
  return cut > 0 ? t.slice(0, cut + 1) : t.slice(0, 80);
}

function parseDialogue(text: string): { speaker: string; cue?: string; offscreen: boolean }[] {
  // best-effort: returns speaker list only; full parsing deferred to shared/prompts.ts (step 2)
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const out: { speaker: string; cue?: string; offscreen: boolean }[] = [];
  for (const l of lines) {
    const m = l.match(/^([^：:]+?)[（(]([^）)]*)[）)]\s*[：:]\s*(.*)$/);
    if (m) {
      const cue = m[2];
      out.push({ speaker: m[1].trim(), cue, offscreen: /画外|O\.S\.|旁白/i.test(cue) });
    }
  }
  return out;
}

export function migrateProject(p: Project): { project: Project; changed: boolean } {
  let changed = false;
  if (!p.meta.slug) { p.meta.slug = "yyt"; changed = true; }
  if (!p.sourceReplacements) { p.sourceReplacements = { ...DEFAULT_REPLACEMENTS }; changed = true; }
  if (p.schemaVersion !== 2) { p.schemaVersion = 2; changed = true; }
  if (!p.artStyleUpdatedAt && p.artStyle) { p.artStyleUpdatedAt = p.meta.updatedAt; changed = true; }

  for (const c of p.characters) {
    if (!c.aliases || c.aliases.length === 0) {
      const seed: Record<string,string[]> = {
        "靳虞": ["whale", "虞姐", "虞虞"],
        "奚明蕊": ["接吻会减肥", "蕊蕊", "小蕊子", "蕊姐"],
      };
      c.aliases = seed[c.name] ?? [];
      changed = true;
    }
    if (!c.look) { c.look = firstSentence(c.appearance); changed = true; }
    if (!c.faceRefs || c.faceRefs.length === 0) {
      const refs = parseFaceRefs(c.notes || "");
      c.faceRefs = refs;
      if (refs.length) changed = true;
    }
    if (!c.slug) {
      c.slug = c.name.toLowerCase().replace(/\s+/g, "-");
      changed = true;
    }
  }

  for (const ep of p.episodes) {
    if (ep.sourceText === undefined) {
      // try reading from sourceMarkdownPath if it's inside the repo
      if (ep.sourceMarkdownPath) {
        const abs = join(process.cwd(), ep.sourceMarkdownPath);
        // PROJECT_ROOT is two levels up from admin; but store uses relative to repo root. Try both.
        const candidates = [
          join(process.cwd(), "..", ep.sourceMarkdownPath),
          join(process.cwd(), ep.sourceMarkdownPath),
        ];
        for (const cand of candidates) {
          if (existsSync(cand)) { try { ep.sourceText = (require("node:fs") as any).readFileSync(cand, "utf8"); changed = true; } catch {} break; }
        }
      }
      if (ep.sourceText === undefined) { ep.sourceText = ""; }
    }
    if (!ep.scriptWarnings) { ep.scriptWarnings = []; changed = true; }
    if (!ep.archive) { ep.archive = []; changed = true; }

    for (const b of ep.beats ?? []) {
      if (!b.summary) { b.summary = ""; }
      if (!b.history) { b.history = []; }
      if (backfillBeatSceneFields(b)) changed = true;
      // migrate clips: keep as-is, mark legacy if missing cast/blocking
      for (const cl of b.clips ?? []) {
        if (cl.cast === undefined || cl.blocking === undefined) {
          cl.legacy = true;
          cl.needsReview = true;
          changed = true;
        }
        if (!cl.takes) { cl.takes = []; changed = true; }
        // derive lines from dialogue if missing
        if (!cl.lines) {
          const parsed = parseDialogue(cl.dialogue || "");
          // store only speaker list; full parsing later; leave lines undefined to avoid bad data
          cl.lines = undefined;
        }
      }
    }
  }
  return { project: p, changed };
}

export function backupProjectFile(projectId: string): string | null {
  const path = join(PROJECTS_DIR, projectId, "project.json");
  if (!existsSync(path)) return null;
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const bak = path + `.bak-${ts}`;
  copyFileSync(path, bak);
  return bak;
}
