// Single-process launcher for Railway.
// Railway only exposes $PORT. We boot Next.js on an internal port and have the
// Fastify API on $PORT also reverse-proxy everything that is not an API route to Next.
// That way both UI and API share a single hostname.

const { spawn, spawnSync } = require("node:child_process");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const PORT = process.env.PORT || "8080";
const WEB_PORT = process.env.WEB_PORT || "3000";

function log(tag, line) {
  process.stdout.write(`[${tag}] ${line}\n`);
}

// 1. Apply schema (idempotent; survives transient DB outages).
log("init", "running prisma db push…");
const push = spawnSync(
  "npx",
  ["--yes", "prisma@5.22.0", "db", "push", "--skip-generate", "--accept-data-loss"],
  { cwd: path.join(ROOT, "apps/api"), stdio: "inherit", env: process.env, shell: true },
);
if (push.status !== 0) {
  log("init", "prisma db push failed (continuing — API will retry on first query)");
}

// 2. Next.js (standalone server)
const webDir = path.join(ROOT, "apps/web/.next/standalone/apps/web");
const webEnv = { ...process.env, PORT: WEB_PORT, HOSTNAME: "127.0.0.1" };
log("web", `starting Next.js on :${WEB_PORT}`);
const web = spawn("node", ["server.js"], { cwd: webDir, env: webEnv, stdio: "inherit" });

// 3. API on $PORT
const apiDir = path.join(ROOT, "apps/api");
const apiEnv = { ...process.env, PORT, HOST: "0.0.0.0", WEB_PROXY_PORT: WEB_PORT };
log("api", `starting Fastify on :${PORT} (proxying UI to :${WEB_PORT})`);
const api = spawn("node", ["dist/index.js"], { cwd: apiDir, env: apiEnv, stdio: "inherit" });

function shutdown(reason) {
  log("init", `shutdown: ${reason}`);
  try { web.kill("SIGTERM"); } catch {}
  try { api.kill("SIGTERM"); } catch {}
  setTimeout(() => process.exit(1), 2000).unref();
}

web.on("exit", (code) => shutdown(`web exited code=${code}`));
api.on("exit", (code) => shutdown(`api exited code=${code}`));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
