import { createServer } from "node:http";
import { createHash, timingSafeEqual, randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { createRooms } from "./rooms.js";
import { signInPage, expiredInvite } from "./signIn.js";

const dist = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
const cookieName = "__Host-talent-owner";
const guestCookie = "__Host-talent-guest";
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
  function getSession(req, name = cookieName) {
    const field = req.headers.cookie
      ?.split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith(name + "="));
    const session = field && sessions.get(field.slice(name.length + 1));
    return session?.name === name ? session : null;
  }
  function revoke(session) {
    if (!session) return;
    sessions.delete(session.id);
    clearTimeout(session.timeout);
    for (const socket of session.sockets) socket.disconnect(true);
  }
  function issue(res, name = cookieName) {
    const id = randomBytes(32).toString("base64url");
    const session = { id, name, sockets: new Set() };
    const maxAge = name === guestCookie ? 3 * 60 * 60 * 1000 : sessionLifetime;
    session.timeout = setTimeout(() => revoke(session), maxAge).unref();
    sessions.set(id, session);
    res.cookie(name, id, { ...cookieOptions, maxAge });
    return session;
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
  // A guest cookie identifies a browser. Only the host can grant a seat.
  // Keep it independent of the owner cookie, even in a preview tab.
  const identity = (name) => (req, res, next) => {
    const session = getSession(req, name);
    if (!session) return res.status(401).json({ error: name === guestCookie
      ? "Open the invitation again to join." : "Sign in again to continue." });
    const id = req.get("X-Practice-Tab");
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id || ""))
      return res.status(400).json({ error: "Open a new interview tab." });
    req.user = { _id: digest(session.id + ":" + id).toString("hex"), session };
    next();
  };
  const rooms = createRooms(identity(cookieName), {
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
  });
  const io = rooms.attach(server, (req, done) =>
    done(null, req.headers.origin === origin && !!(getSession(req) || getSession(req, guestCookie))),
  );
  io.use((socket, next) => {
    const session = getSession(socket.request, socket.data.role === "host" ? cookieName : guestCookie);
    if (!session || session !== socket.data.session) return next(Error("Reopen the invitation."));
    session.sockets.add(socket);
    socket.once("disconnect", () => session.sockets.delete(socket));
    next();
  });
  app.get("/join/:id", rateLimit({ windowMs: 60000, limit: 60 }), (req, res) => {
    res.set("X-Robots-Tag", "noindex, nofollow");
    if (!rooms.has(req.params.id)) return res.status(410).type("html").send(expiredInvite());
    const visitor = getSession(req, guestCookie) || issue(res, guestCookie);
    visitor.visits ??= new Set();
    for (const id of visitor.visits) if (!rooms.has(id)) visitor.visits.delete(id);
    visitor.visits.add(req.params.id);
    res.sendFile(path.join(dist, "guest.html"));
  });
  app.post("/api/rooms/:id/join",
    rateLimit({ windowMs: 60000, limit: 40, message: { error: "Please wait a minute before retrying." } }),
    identity(guestCookie), express.json({ limit: "2kb" }), rooms.join);
  app.use("/assets", (req, res, next) => {
    if (getSession(req) || Array.from(getSession(req, guestCookie)?.visits || []).some(rooms.has)) return next();
    res.sendStatus(401);
  }, express.static(path.join(dist, "assets")));
  app.use((req, res, next) => {
    if (getSession(req)) return next();
    if (
      req.method === "GET" &&
      req.accepts("html") &&
      !req.path.startsWith("/api/") &&
      !req.path.startsWith("/private/") &&
      !req.path.startsWith("/assets/")
    ) {
      const safe = /^\/[\w/-]{1,80}$/.test(req.path) ? req.path : "/dashboard";
      return res.type("html").send(signInPage(false, safe));
    }
    res.status(401).json({ error: "Sign in again to continue." });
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
