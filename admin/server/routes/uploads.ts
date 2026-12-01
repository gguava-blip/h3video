import { join } from "node:path";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { PROJECT_ROOT, OUTPUT_DIR } from "../config";
import { UPLOADS_DIR } from "../storage";
import { isInside } from "../storage";

export async function handleUploadsApi(req: Request, path: string): Promise<Response | null> {
  const m = path.match(/^\/api\/projects\/([^/]+)\/uploads$/);
  if (!m || req.method !== "POST") return null;
  const projectId = decodeURIComponent(m[1]);
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ message: "缺少文件" }, { status: 400 });
  const purpose = String(form.get("purpose") ?? "face");
  if (!existsSync(UPLOADS_DIR)) mkdirSync(UPLOADS_DIR, { recursive: true });
  const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")) : ".bin";
  const safeExt = [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext.toLowerCase()) ? ext.toLowerCase() : ".bin";
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${safeExt}`;
  const abs = join(UPLOADS_DIR, name);
  const buf = Buffer.from(await file.arrayBuffer());
  writeFileSync(abs, buf);
  const rel = `assets/studio/uploads/${name}`;
  return Response.json({ path: rel, url: `/api/files/uploads/${name}`, size: buf.byteLength, purpose, projectId });
}
