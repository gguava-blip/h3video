import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { PROJECT_ROOT, FANQIE_VENV, FANQIE_DL_DIR, FANQIE_SCRIPT } from "../config";
import { mcpCall } from "../magpie";

function runFanqie(chapterId: string, outPath: string): Promise<{ ok: boolean; text?: string; error?: string }> {
  return new Promise((resolve) => {
    const py = join(FANQIE_VENV, "bin", "python");
    if (!existsSync(py)) { resolve({ ok: false, error: "venv missing" }); return; }
    if (!existsSync(FANQIE_SCRIPT)) { resolve({ ok: false, error: "decoder script missing" }); return; }
    if (!existsSync(FANQIE_DL_DIR + "/downloader.py")) { resolve({ ok: false, error: "downloader.py missing" }); return; }
    const p = spawn(py, [FANQIE_SCRIPT, chapterId, outPath], {
      env: { ...process.env, FANQIE_DL_DIR, PYTHONPATH: FANQIE_DL_DIR },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let err = "";
    p.stderr.on("data", (d) => { err += d; });
    p.on("close", (code) => {
      if (code !== 0) resolve({ ok: false, error: err || `exit ${code}` });
      else {
        try {
          const fs = require("node:fs");
          const text = fs.readFileSync(outPath, "utf8");
          resolve({ ok: true, text });
        } catch (e) { resolve({ ok: false, error: String(e) }); }
      }
    });
    p.on("error", (e) => resolve({ ok: false, error: String(e) }));
  });
}

export async function handleImportApi(req: Request, path: string): Promise<Response | null> {
  if (path !== "/api/import/fanqie" || req.method !== "POST") return null;
  const body = (await req.json()) as { url?: string };
  const url = (body.url || "").trim();
  const m = url.match(/reader\/(\d+)/);
  if (!m) return Response.json({ message: "URL 里没有 chapter id" }, { status: 400 });
  const chapterId = m[1];
  const outPath = join(PROJECT_ROOT, "assets", "fanqie-voice-hall", "ch01", `import-${chapterId}.md`);
  mkdirSync(join(PROJECT_ROOT, "assets", "fanqie-voice-hall", "ch01"), { recursive: true });
  const res = await runFanqie(chapterId, outPath);
  if (!res.ok) return Response.json({ message: res.error ?? "解码失败" }, { status: 500 });
  // extract title from first line
  const firstLine = (res.text || "").split("\n").find((l) => l.startsWith("#")) || `第 ${chapterId} 章`;
  const title = firstLine.replace(/^#\s*/, "").trim();
  const rel = `assets/fanqie-voice-hall/ch01/import-${chapterId}.md`;
  return Response.json({ title, text: res.text, readerUrl: url, sourceMarkdownPath: rel, fanqieChapterId: chapterId });
}
