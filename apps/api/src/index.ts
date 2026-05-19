import Fastify from "fastify";
import cors from "@fastify/cors";
import proxy from "@fastify/http-proxy";
import { config } from "./config.js";
import { registerRoutes } from "./routes.js";
import { runIndexer } from "./indexer.js";

const app = Fastify({
  logger: {
    transport: process.env.NODE_ENV === "production"
      ? undefined
      : { target: "pino-pretty", options: { translateTime: "HH:MM:ss", ignore: "pid,hostname" } },
  },
});

await app.register(cors, { origin: config.corsOrigin });

// API endpoints under /api/*
await app.register(async (instance) => {
  await registerRoutes(instance);
}, { prefix: "/api" });

// Reverse-proxy everything else to Next.js standalone server.
const webProxyPort = process.env.WEB_PROXY_PORT;
if (webProxyPort) {
  await app.register(proxy, {
    upstream: `http://127.0.0.1:${webProxyPort}`,
    prefix: "/",
    rewritePrefix: "/",
    proxyPayloads: false,
    // Don't register a duplicate OPTIONS catch-all (CORS plugin already owns it)
    httpMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"],
  });
  app.log.info(`Proxying non-/api requests to Next.js at :${webProxyPort}`);
}

app.listen({ port: config.port, host: config.host })
  .then((url) => {
    app.log.info(`API listening at ${url}`);
    runIndexer().catch((e) => app.log.error({ err: e }, "indexer crashed"));
  })
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
