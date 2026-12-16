import { createServer } from "node:http";
import { createHash, timingSafeEqual, randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { createRooms } from "./rooms.js";
import { signInPage } from "./signIn.js";

const dist = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
const cookieName = "__Host-talent-owner";
const sessionLifetime = 12 * 60 * 60 * 1000;
const digest = (value) => createHash("sha256").update(value).digest();
const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" };

export function createOwnerServer({ password, origin }) {
  if (typeof password !== "string" || password.length < 24)
    throw Error("Set a strong OWNER_PASSWORD of at least 24 characters in Render.");
  if (!origin || !origin.startsWith("https://") || new URL(origin).origin !== origin)
    throw Error("An HTTPS service origin is required.");
  const app = express(),
    server = createServer(app);
  const expected = digest(password);
  const sessions = new Map();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  function getSession(req) {
    const field = req.headers.cookie
      ?.split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith(cookieName + "="));
    return field && sessions.get(field.slice(cookieName.length + 1));
  }
  function revoke(session) {
    if (!session) return;
    sessions.delete(session.id);
    clearTimeout(session.timeout);
    for (const socket of session.sockets) socket.disconnect(true);
  }
  function issue(res) {
    const id = randomBytes(32).toString("base64url");
    const session = { id, sockets: new Set() };
    session.timeout = setTimeout(() => revoke(session), sessionLifetime).unref();
    sessions.set(id, session);
    res.cookie(cookieName, id, { ...cookieOptions, maxAge: sessionLifetime });
  }
  app.use((req, res, next) => {
    res.set({
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(self), microphone=(self), geolocation=()",
      "Content-Security-Policy":
        "frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
    });
    if (req.method !== "GET" && req.method !== "HEAD" && req.headers.origin !== origin)
      return res.sendStatus(403);
    next();
  });
  app.get("/health", (_req, res) => res.status(200).send("ok"));
  const attempts = rateLimit({
    windowMs: 60000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: "Please wait a minute before signing in again.",
  });
  app.post("/sign-in", attempts, express.urlencoded({ extended: false, limit: "1kb" }), (req, res) => {
    if (typeof req.body?.password !== "string" || !timingSafeEqual(digest(req.body.password), expected))
      return res.status(401).type("html").send(signInPage(true));
    revoke(getSession(req));
    issue(res);
    const dest = req.body.next;
    const valid =
      typeof dest === "string" &&
      /^\/(?:dashboard|problem(?:\/[a-z0-9-]+)?|interview(?:\/[a-zA-Z0-9_-]{32})?)$/.test(dest);
    res.redirect(303, valid ? dest : "/dashboard");
  });
  app.post("/sign-out", (req, res) => {
    revoke(getSession(req));
    res.clearCookie(cookieName, cookieOptions);
    res.redirect(303, "/");
  });
  app.use((req, res, next) => {
    if (getSession(req)) return next();
    if (
      req.method === "GET" &&
      req.accepts("html") &&
      !req.path.startsWith("/api/") &&
      !req.path.startsWith("/assets/")
    ) {
      const safe = /^\/[\w/-]{1,80}$/.test(req.path) ? req.path : "/dashboard";
      return res.type("html").send(signInPage(false, safe));
    }
    res.status(401).json({ error: "Sign in again to continue." });
  });
  const rooms = createRooms((req, res, next) => {
    const id = req.get("X-Practice-Tab");
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id || ""))
      return res.status(400).json({ error: "Open a new interview tab." });
    req.user = { _id: digest(getSession(req).id + ":" + id).toString("hex") };
    next();
  });
  const io = rooms.attach(server, (req, done) =>
    done(null, req.headers.origin === origin && !!getSession(req)),
  );
  io.use((socket, next) => {
    const session = getSession(socket.request);
    if (!session) return next(Error("Sign in again."));
    session.sockets.add(socket);
    socket.once("disconnect", () => session.sockets.delete(socket));
    next();
  });
  app.use("/api/rooms", express.json({ limit: "2kb" }), rooms.router);
  app.use("/api", (_req, res) => res.status(404).json({ error: "Unknown route." }));
  app.use(express.static(dist));
  app.get("/{*path}", (_req, res) => res.sendFile(path.join(dist, "index.html")));
  server.on("close", () => {
    for (const session of sessions.values()) revoke(session);
  });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createOwnerServer({
    password: process.env.OWNER_PASSWORD,
    origin: process.env.RENDER_EXTERNAL_URL,
  });
  server.listen(Number(process.env.PORT || 10000), "0.0.0.0", () =>
    console.log("Talent IQ owner portal ready."),
  );
}
