import { spawn } from "bun";

const api = spawn({
  cmd: ["bun", "--watch", "server/index.ts"],
  cwd: import.meta.dir + "/..",
  stdout: "inherit",
  stderr: "inherit",
});

const web = spawn({
  cmd: ["bunx", "vite"],
  cwd: import.meta.dir + "/..",
  stdout: "inherit",
  stderr: "inherit",
});

process.on("SIGINT", () => {
  api.kill();
  web.kill();
  process.exit(0);
});
