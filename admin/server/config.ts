import { join } from "node:path";

export const PORT = Number(process.env.ADMIN_PORT ?? 3080);
export const HOST = process.env.ADMIN_HOST ?? "127.0.0.1";
export const PROJECT_ROOT = join(import.meta.dir, "../..");
export const OUTPUT_DIR = join(PROJECT_ROOT, "assets", "studio");
export const PROJECTS_DIR = join(OUTPUT_DIR, "projects");

export const DEFAULT_ASPECT = "9:16";

export const MAGPIE_BASE =
  process.env.MAGPIE_BASE ??
  process.env.OPENAI_BASE_URL ??
  "http://127.0.0.1:3425";
export const MAGPIE_MCP_URL =
  process.env.MAGPIE_MCP_URL ?? `${MAGPIE_BASE}/mcp/magpie/image`;

export const IMAGE_MODEL = "grok/grok-imagine-image-quality";
export const VIDEO_MODEL = "grok/grok-imagine-video-1.5";
export const SCRIPT_MODEL = "grok/grok-4.7";

export const FANQIE_VENV = process.env.FANQIE_VENV ?? "/home/guava/Projects/h3video/.venv-fanqie";
export const FANQIE_DL_DIR = process.env.FANQIE_DL_DIR ?? join(process.env.HOME ?? "", ".cache", "fanqie-dl");
export const FANQIE_SCRIPT = join(PROJECT_ROOT, "scripts", "fanqie-decode-chapter.py");

export function token01Key(): string | undefined {
  return process.env.TOKEN01_API_KEY ?? process.env.OPENAI_API_KEY;
}
