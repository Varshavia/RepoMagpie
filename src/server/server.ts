// magpie ui's server (decision 0021, docs/ui.md): node:http on 127.0.0.1 only, while the command
// runs. Every request passes the security rules of docs/ui.md §3 in this order: Host, the session
// (the opening URL's single exchange, or the cookie), the route and method, then for writes the
// Origin, the X-Magpie-Token header, the content type and the body size. Then api.ts calls core.
// No CORS headers, ever.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { currentProject, recordProject } from "../core/recent-projects.ts";
import { locateJournal } from "../core/save.ts";
import type { Context } from "../core/save.ts";
import { endpoints } from "./api.ts";
import { watchJournals, type LiveOptions, type Watched } from "./live.ts";

export interface ServerOptions {
  context: Context;
  port?: number; // 0 or none: a free port chosen by the operating system
  open: (path: string) => Promise<void>; // opens a note in the default editor (POST /api/open)
  log: (line: string) => void; // details of unexpected errors, for the terminal
  assets?: string; // the app's folder; default dist/ui/ (npm run build)
  live?: LiveOptions & { keepAliveMs?: number };
  requestTimeoutMs?: number; // a request whose body never ends is cut off after this; default 30 s
}

export interface UiServer {
  address: string;
  port: number;
  token: string; // the opening URL's token: it works once
  cookie: string; // the session cookie's value
  writeToken: string; // the X-Magpie-Token the page gets from its meta tag
  url: string; // the opening URL, with the token
  close: () => Promise<void>;
}

const HOST = "127.0.0.1";
const MAX_BODY = 1024 * 1024;
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
// dist/ui/ from both src/server/ (run from source) and dist/cli/ (the bundle, the package).
const DEFAULT_ASSETS = fileURLToPath(new URL("../../dist/ui/", import.meta.url));
const NOT_BUILT = "The app isn't built. Run npm run build, then start repomagpie ui again.";
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
};
const TOKEN_META = '<meta name="magpie-token" content="">';
const BUG = "Something went wrong in RepoMagpie. The terminal running repomagpie ui shows the details.";

export async function startServer(options: ServerOptions): Promise<UiServer> {
  // Three secrets, so one that leaks isn't the others: the opening URL's token (in the opener's
  // command line and on stdout), the cookie's value, and the write token the page reads.
  const [token, session, write] = [secret(), secret(), secret()];
  let used = false; // the opening URL's token, once exchanged
  const assets = loadAssets(options.assets ?? DEFAULT_ASSETS);
  const streams = new Set<ServerResponse>();
  const broadcast = (event: string, data: unknown) => {
    for (const stream of streams) stream.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  // Live updates: each journal's notes/ folder, also when it doesn't exist yet. The project's
  // watcher follows the project switcher (decision 0070): the old one stops, the new one starts,
  // and every open tab is told, so none goes on showing or writing to the project it left.
  const notify = (scope: Watched["scope"], files: string[]) => broadcast("notes-changed", { journal: scope, files });
  const watchProject = () => {
    const project = locateJournal("project", options.context);
    return project.error ? () => {} : watchJournals([{ scope: "project", path: project.path }], notify, options.live);
  };
  let stopProject = () => {};
  const api = endpoints(options.context, options.open, () => {
    stopProject();
    stopProject = watchProject();
    broadcast("project-changed", { current: currentProject(options.context) });
  });
  let port = 0;

  const cookieName = () => `magpie_${port}`;
  const hasSession = (req: IncomingMessage) =>
    same((req.headers.cookie ?? "").split(/;\s*/).find((pair) => pair.startsWith(`${cookieName()}=`))?.slice(cookieName().length + 1), session);

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader("Content-Security-Policy", CSP);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    const method = req.method ?? "GET";
    const [path, search = ""] = (req.url ?? "/").split(/\?(.*)/s);
    const query = new URLSearchParams(search);

    // Against DNS rebinding: only the names this server is reached by.
    if (req.headers.host !== `${HOST}:${port}` && req.headers.host !== `localhost:${port}`) {
      return json(res, 403, { error: `This server answers only requests to ${HOST}:${port}.` });
    }
    // The token in the opening URL is exchanged once for the cookie, and leaves the address bar. A
    // wrong token doesn't use it up; the right one used again gets where to go instead.
    if (path === "/" && method === "GET" && query.has("token")) {
      if (!same(query.get("token") ?? undefined, token)) return json(res, 401, { error: "Wrong session token. Open the URL repomagpie ui printed." });
      if (used) return alreadyUsed(req, res, `http://${HOST}:${port}/`);
      used = true;
      res.writeHead(303, { Location: "/", "Set-Cookie": `${cookieName()}=${session}; HttpOnly; SameSite=Strict; Path=/` });
      res.end();
      return;
    }
    if (!hasSession(req)) return json(res, 401, { error: "No session. Open the URL repomagpie ui printed; it holds the session token." });

    if (path === "/" || path.startsWith("/assets/")) {
      const file = path === "/" ? assets.get("index.html") : assets.get(path.slice("/assets/".length));
      if (!file) return json(res, 404, { error: assets.size ? "Not found." : NOT_BUILT });
      if (method !== "GET") return notAllowed(res, ["GET"]);
      // The page gets the write token for the X-Magpie-Token header, only with the session cookie.
      const body = path === "/" ? Buffer.from(file.body.toString("utf8").replace(TOKEN_META, `<meta name="magpie-token" content="${write}">`)) : file.body;
      res.writeHead(200, { "Content-Type": file.type, "Content-Length": body.length });
      res.end(body);
      return;
    }
    if (path === "/api/events") {
      if (method !== "GET") return notAllowed(res, ["GET"]);
      res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", Connection: "keep-alive" });
      res.write(": connected\n\n");
      streams.add(res);
      req.on("close", () => streams.delete(res));
      return;
    }

    const route = api[path];
    if (!route) return json(res, 404, { error: "Not found." });
    const handler = route[method];
    if (!handler) return notAllowed(res, Object.keys(route).sort());

    let body: Record<string, unknown> = {};
    if (method === "POST" || method === "PATCH") {
      // Pages on other local ports are same-site for cookies, so the origin is checked as well.
      const origin = req.headers.origin;
      if (origin !== `http://${HOST}:${port}` && origin !== `http://localhost:${port}`) return json(res, 403, { error: "Writes are accepted only from the app itself." });
      if (!same(header(req, "x-magpie-token"), write)) return json(res, 403, { error: "A write needs the X-Magpie-Token header." });
      if ((req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase() !== "application/json") {
        return json(res, 415, { error: "Writes accept Content-Type: application/json only." });
      }
      // A body announced as far too big is refused before it is read, then cut off (red-team R7). One
      // a little too big is read to its end first (readBody keeps none of it past 1 MB): answering
      // while a client still sends makes some systems (macOS) reset the connection, and lose the 413.
      if (Number(req.headers["content-length"]) > MAX_BODY + DRAIN) {
        res.on("finish", () => req.destroy());
        return json(res, 413, { error: "The request body is over 1 MB." });
      }
      const bytes = await readBody(req);
      if (!bytes) return json(res, 413, { error: "The request body is over 1 MB." });
      let parsed: unknown;
      try {
        parsed = JSON.parse(bytes.toString("utf8"));
      } catch {
        return json(res, 400, { error: "The request body is not valid JSON." });
      }
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return json(res, 400, { error: "The request body must be a JSON object." });
      body = parsed as Record<string, unknown>;
    }
    const reply = await handler({ query, body });
    json(res, reply.status, reply.document);
  }

  // A body that never ends is cut off after 30 s, not Node's 5 minutes; Node checks every second
  // (red-team R7).
  const requestTimeout = options.requestTimeoutMs ?? 30_000;
  const server = createServer({ requestTimeout, connectionsCheckingInterval: Math.min(1000, requestTimeout) }, (req, res) => {
    handle(req, res).catch((error: Error) => {
      options.log(`repomagpie ui: ${req.method} ${(req.url ?? "").split("?")[0]} failed: ${error.stack ?? error.message}`);
      if (!res.headersSent) json(res, 500, { error: BUG });
      else res.end();
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, HOST, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address() as AddressInfo;
  port = address.port;

  const personal = locateJournal("personal", options.context).path;
  const stopPersonal = watchJournals([{ scope: "personal", path: personal }], notify, options.live);
  stopProject = watchProject();
  // The repository it starts in counts as used, for the switcher's recent list.
  const started = currentProject(options.context);
  if (started) recordProject(personal, started, options.context.cwd);
  const keepAlive = setInterval(() => {
    for (const stream of streams) stream.write(": keep-alive\n\n");
  }, options.live?.keepAliveMs ?? 30_000);
  keepAlive.unref();

  return {
    address: address.address,
    port,
    token,
    cookie: session,
    writeToken: write,
    url: `http://${HOST}:${port}/?token=${token}`,
    close: () => {
      stopPersonal();
      stopProject();
      clearInterval(keepAlive);
      for (const stream of streams) stream.end();
      return new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
}

const secret = () => randomBytes(32).toString("hex");

// Whether `value` is `expected`, compared in constant time.
function same(value: string | undefined, expected: string): boolean {
  const bytes = Buffer.from(value ?? "");
  const wanted = Buffer.from(expected);
  return bytes.length === wanted.length && timingSafeEqual(bytes, wanted);
}

// The opening URL used a second time: a page for a browser, JSON for anything else, saying what to do.
function alreadyUsed(req: IncomingMessage, res: ServerResponse, app: string): void {
  const message = `This link was already used. If this browser already has the app open, go to ${app}. Otherwise, stop repomagpie ui and start repomagpie ui again for a new link.`;
  if (!/\btext\/html\b/.test(req.headers.accept ?? "")) return json(res, 401, { error: message });
  const body = Buffer.from(`<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>RepoMagpie: link already used</title></head><body><h1>This link was already used</h1><p>If this browser already has the app open, go to <a href="/">${app}</a>.</p><p>Otherwise, stop repomagpie ui and start repomagpie ui again for a new link.</p></body></html>\n`);
  res.writeHead(401, { "Content-Type": "text/html; charset=utf-8", "Content-Length": body.length });
  res.end(body);
}

function json(res: ServerResponse, status: number, document: unknown): void {
  const body = Buffer.from(JSON.stringify(document));
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": body.length });
  res.end(body);
}

function notAllowed(res: ServerResponse, methods: string[]): void {
  res.setHeader("Allow", methods.join(", "));
  json(res, 405, { error: `This path accepts ${methods.join(", ")} only.` });
}

function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? undefined : value;
}

// The whole body, or null when it is over 1 MB, with or without Content-Length (red-team R7). Past
// 1 MB nothing more is kept. A body a little too big (up to DRAIN more) is read to its end and
// dropped, so its client gets the 413 instead of a reset connection; past that the connection is
// cut off at once, so a sender that goes on can't hold it until the request timeout.
const DRAIN = 1024 * 1024;
function readBody(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
      else chunks.length = 0;
      if (size > MAX_BODY + DRAIN) {
        resolve(null);
        req.destroy();
      }
    });
    req.on("end", () => resolve(size > MAX_BODY ? null : Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// The app's files, listed once at startup: the only files the server ever serves. A request names
// one of them exactly or gets 404; its path is never joined to a folder. No folder (the app isn't
// built, when run from source): no files; the API still works.
function loadAssets(folder: string): Map<string, { body: Buffer; type: string }> {
  const files = new Map<string, { body: Buffer; type: string }>();
  if (!existsSync(folder)) return files;
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = join(entry.parentPath, entry.name);
    const name = full.slice(folder.length).replace(/^[\\/]+/, "").replace(/\\/g, "/");
    files.set(name, { body: readFileSync(full), type: TYPES[extname(name)] ?? "application/octet-stream" });
  }
  return files;
}
