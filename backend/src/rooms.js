import { randomBytes, randomUUID } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { Server } from "socket.io";
import * as Y from "yjs";
import { PROBLEMS } from "../../frontend/src/data/problems.js";

const secret = () => randomBytes(24).toString("base64url");
const lifetime = 2 * 60 * 60 * 1000;
const maxUpdate = 128 * 1024;

// Each room belongs to one server process. Only the two admitted accounts can
// get short-lived socket tickets. Never send host credentials in a share link.
export function createRooms(auth, { iceServers = [] } = {}) {
  const router = Router();
  const rooms = new Map();
  const tickets = new Map();
  const limit = (count) =>
    rateLimit({
      limit: count,
      windowMs: 60000,
      keyGenerator: (req) => String(req.user._id),
      message: { error: "Too many requests. Try again in a minute." },
      standardHeaders: true,
      legacyHeaders: false,
    });

  function end(room, reason) {
    clearTimeout(room.timer);
    rooms.delete(room.id);
    for (const socket of Object.values(room.members)) {
      socket.emit("ended", reason);
      socket.disconnect(true);
    }
    room.doc.destroy();
  }

  router.use(auth);
  router.post("/", limit(6), (req, res) => {
    const problem = req.body?.problem;
    if (typeof problem !== "string" || !Object.hasOwn(PROBLEMS, problem))
      return res.status(400).json({ error: "Choose a practice problem." });
    if (rooms.size >= 200) return res.status(503).json({ error: "All rooms are busy." });
    const id = secret();
    const doc = new Y.Doc();
    doc.getText("code").insert(0, PROBLEMS[problem].starterCode.javascript);
    const room = {
      id,
      problem,
      doc,
      host: String(req.user._id),
      guest: null,
      members: {},
      messages: [],
      bytes: 0,
    };
    room.timer = setTimeout(() => end(room, "This two-hour interview has expired."), lifetime).unref();
    rooms.set(id, room);
    res.status(201).json({ id });
  });

  router.post("/:id/ticket", limit(40), (req, res) => {
    const room = rooms.get(req.params.id);
    if (!room)
      return res.status(404).json({ error: "This room has ended or the invitation is invalid." });
    const user = String(req.user._id);
    const role = room.host === user ? "host" : "guest";
    if (role === "guest") {
      if (room.guest && room.guest !== user)
        return res.status(403).json({ error: "Both seats in this interview are taken." });
      room.guest = user;
    }
    const ticket = secret();
    tickets.set(ticket, { room, role });
    setTimeout(() => tickets.delete(ticket), 15000).unref();
    res.set("Cache-Control", "no-store").json({ ticket });
  });

  function attach(server, allowRequest) {
    const io = new Server(server, {
      serveClient: false,
      transports: ["websocket"],
      maxHttpBufferSize: maxUpdate,
      ...(allowRequest ? { allowRequest } : {}),
    });
    io.use((socket, next) => {
      const token = socket.handshake.auth?.ticket;
      const entry = tickets.get(token);
      tickets.delete(token);
      if (!entry || !rooms.has(entry.room.id))
        return next(new Error("Invalid or expired room ticket."));
      socket.data = entry;
      next();
    });
    io.on("connection", (socket) => {
      const { room, role } = socket.data;
      if (!rooms.has(room.id)) return socket.disconnect(true);
      const partner = () => room.members[role === "host" ? "guest" : "host"];
      const previous = room.members[role];
      if (previous) {
        previous.emit("ended", "This seat was opened in another tab.");
        previous.disconnect(true);
      }
      room.members[role] = socket;
      socket.emit("ready", {
        role,
        problem: room.problem,
        messages: room.messages,
        iceServers,
        state: Y.encodeStateAsUpdate(room.doc),
        vector: Y.encodeStateVector(room.doc),
      });
      if (partner()) {
        socket.emit("paired", partner().id);
        partner().emit("paired", socket.id);
      }
      socket.on("disconnect", () => {
        if (room.members[role] === socket) {
          delete room.members[role];
          partner()?.emit("alone");
        }
      });
      let reset = Date.now(),
        count = 0;
      socket.use((_packet, next) => {
        if (Date.now() - reset > 1000) {
          reset = Date.now();
          count = 0;
        }
        if (++count > 160) return socket.disconnect(true);
        if (rooms.has(room.id) && room.members[role] === socket) next();
      });
      socket.on("edit", (data) => {
        if (!Buffer.isBuffer(data) || !data.length || data.length > maxUpdate) return;
        room.bytes += data.length;
        if (room.bytes > 4 * 1024 * 1024)
          return end(room, "The shared document reached its edit limit.");
        try {
          Y.applyUpdate(room.doc, data);
          partner()?.emit("edit", data);
        } catch {
          socket.disconnect(true);
        }
      });
      socket.on("say", (text) => {
        if (typeof text !== "string" || !text.trim() || text.length > 1000) return;
        const message = { id: randomUUID(), role, text: text.trim(), at: Date.now() };
        room.messages.push(message);
        if (room.messages.length > 100) room.messages.shift();
        socket.emit("message", message);
        partner()?.emit("message", message);
      });
      socket.on("signal", (target, payload) => {
        if (partner() && partner().id === target && payload && typeof payload === "object")
          partner().emit("signal", socket.id, payload);
      });
      socket.on("endRoom", () => {
        if (role === "host") end(room, "The host ended this interview.");
      });
    });
    server.on("close", () => {
      for (const room of rooms.values()) end(room, "Server stopped.");
      tickets.clear();
    });
    return io;
  }
  return { router, attach };
}
