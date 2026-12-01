import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { PROJECT_ROOT, FANQIE_VENV, FANQIE_DL_DIR, FANQIE_SCRIPT } from "./config";

export function fanqieAvailable(): boolean {
  return existsSync(join(FANQIE_VENV, "bin", "python")) && existsSync(FANQIE_SCRIPT) && existsSync(join(FANQIE_DL_DIR, "downloader.py"));
}

export function decodeChapter(chapterId: string, outPath: string): Promise<{ ok: boolean; text?: string; error?: string }> {
  return new Promise((resolve) => {
    const py = join(FANQIE_VENV, "bin", "python");
    if (!fanqieAvailable()) { resolve({ ok: false, error: "fanqie decoder not available" }); return; }
    mkdirSync(join(outPath, ".."), { recursive: true });
    // outPath may be file or dir; pass as-is (script handles both)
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
          // if outPath is dir, file is ch01-from-html-decoded.md inside
          let file = outPath;
          if (!file.endsWith(".md")) file = join(outPath, "ch01-from-html-decoded.md");
          const text = fs.readFileSync(file, "utf8");
          resolve({ ok: true, text });
        } catch (e) { resolve({ ok: false, error: String(e) }); }
      }
    });
    p.on("error", (e) => resolve({ ok: false, error: String(e) }));
  });
}

export { PROJECT_ROOT };
