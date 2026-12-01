import { join } from "node:path";
import { existsSync } from "node:fs";
import { HOST, PORT, PROJECT_ROOT, OUTPUT_DIR, MAGPIE_BASE } from "./config";
import { handleProjectApi } from "./routes/projects";
import { handleJobsApi } from "./routes/jobs";
import { handleUploadsApi } from "./routes/uploads";
import { handleSystemApi } from "./routes/system";
import { handleImportApi } from "./routes/import";
import { handleGenerateApi } from "./routes/generate";
import { initJobs } from "./jobs";
import { mimeFor, isInside, KIND_DIRS } from "./storage";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

Bun.serve({
  hostname: HOST,
  port: PORT,
  idleTimeout: 255,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Allow-Origin": "http://127.0.0.1:5173",
        },
      });
    }

    try {
      if (path === "/api/health") {
        return json({ ok: true, magpie: MAGPIE_BASE });
      }

      const projectRes = await handleProjectApi(req, path);
      if (projectRes) return projectRes;

      const jobsRes = await handleJobsApi(req, path);
      if (jobsRes) return jobsRes;

      const uploadsRes = await handleUploadsApi(req, path);
      if (uploadsRes) return uploadsRes;

      const systemRes = await handleSystemApi(req, path);
      if (systemRes) return systemRes;

      const importRes = await handleImportApi(req, path);
      if (importRes) return importRes;

      const genRes = await handleGenerateApi(req, path);
      if (genRes) return genRes;

      const fileMatch = path.match(/^\/api\/files\/([^/]+)\/(.+)$/);
      if (fileMatch) {
        const [, kind, name] = fileMatch;
        if (name.includes("..") || name.includes("\0")) {
          return json({ message: "forbidden" }, 403);
        }
        const dir = KIND_DIRS[kind];
        if (!dir) return json({ message: "not found" }, 404);
        const filePath = join(dir, name);
        if (!isInside(dir, filePath)) return json({ message: "forbidden" }, 403);
        const file = Bun.file(filePath);
        if (!(await file.exists())) return json({ message: "not found" }, 404);

        const headers = new Headers({ "Content-Type": mimeFor(name), "Cache-Control": "public, max-age=31536000, immutable" });
        if (req.method === "HEAD") return new Response(null, { status: 200, headers });
        const range = req.headers.get("range");
        if (range) {
          const m = range.match(/bytes=(\d+)-(\d*)/);
          if (m) {
            const start = Number(m[1]);
            const end = m[2] ? Number(m[2]) : (await file.size) - 1;
            const chunk = file.slice(start, end + 1);
            return new Response(chunk, {
              status: 206,
              headers: new Headers({
                "Content-Type": mimeFor(name),
                "Content-Range": `bytes ${start}-${end}/${await file.size}`,
                "Accept-Ranges": "bytes",
                "Content-Length": String(end - start + 1),
              }),
            });
          }
        }
        return new Response(file, { headers });
      }

      if (req.method === "GET" && existsSync(join(PROJECT_ROOT, "admin", "dist"))) {
        // handled below
      }

      const DIST = join(PROJECT_ROOT, "admin", "dist");
      if (req.method === "GET" && existsSync(DIST)) {
        const rel = path === "/" ? "index.html" : path.replace(/^\//, "");
        let filePath = join(DIST, rel);
        if (!existsSync(filePath) || !isInside(DIST, filePath)) {
          filePath = join(DIST, "index.html");
        }
        const file = Bun.file(filePath);
        return new Response(file);
      }

      return json({ message: "H3 Studio API", docs: "/api/health" });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return json({ ok: false, message }, 500);
    }
  },
});

console.log(`漫剧工作流 API http://${HOST}:${PORT}`);
console.log(`成片目录 ${OUTPUT_DIR}`);
initJobs().catch((e) => console.error("initJobs failed", e));
