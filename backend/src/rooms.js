import { randomBytes, randomUUID } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { Server } from "socket.io";
import * as Y from "yjs";
import { roomClock } from "./roomClock.js";
import { PROBLEMS } from "../../frontend/src/data/problems.js";

const secret = () => randomBytes(24).toString("base64url");
const maxUpdate = 128 * 1024;

// A single-use socket ticket authenticates a connection. Guest connections
// remain outside the shared document until the host approves that exact request.
export function createRooms(auth, { iceServers = [] } = {}) {
  const router = Router();
  const rooms = new Map();
  const codes = new Map();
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

  function scheduleEnd(room) {
    clearTimeout(room.timer);
    room.timer = setTimeout(() => end(room, "This interview has expired."),
      room.clock.snapshot().remaining).unref();
  }

  function sendClock(room) {
    const time = room.clock.snapshot();
    for (const peer of Object.values(room.members)) peer.emit("clock", time);
  }

  function pair(room) {
    const { host, guest } = room.members;
    if (!host || !guest) return;
    room.callId = randomUUID();
    host.emit("paired", guest.id, room.callId);
    guest.emit("paired", host.id, room.callId);
  }

  function end(room, reason) {
    clearTimeout(room.timer);
    rooms.delete(room.id);
    codes.delete(room.code);
    for (const request of room.waiting.values()) reject(request, reason);
    for (const [key, ticket] of tickets) if (ticket.room === room) tickets.delete(key);
    for (const socket of Object.values(room.members)) {
      socket.emit("ended", reason);
      socket.disconnect(true);
    }
    room.doc.destroy();
  }

  router.use(auth);
  router.post("/mine", limit(45), (req, res) => {
    const items = [];
    for (const room of rooms.values()) {
      if (room.host === req.user._id) items.push({
        id: room.id, code: room.code, problem: room.problem,
        connected: Boolean(room.members.guest),
      });
    }
    res.json({ rooms: items });
  });
  router.post("/:id/close", limit(12), (req, res) => {
    const room = rooms.get(req.params.id);
    if (!room || room.host !== req.user._id) return res.status(404).json({ error: "Room unavailable." });
    end(room, "The host ended this interview.");
    res.json({ closed: true });
  });
  router.post("/", limit(6), (req, res) => {
    const problem = req.body?.problem;
    if (typeof problem !== "string" || !Object.hasOwn(PROBLEMS, problem))
      return res.status(400).json({ error: "Choose a practice problem." });
    if (rooms.size >= 200) return res.status(503).json({ error: "All rooms are busy." });
    if ([...rooms.values()].filter((room) => room.host === req.user._id).length >= 4)
      return res.status(409).json({ error: "Close one of your four active rooms before creating another." });
    const id = secret();
    let code;
    do { code = randomBytes(5).toString("hex").toUpperCase(); } while (codes.has(code));
    const doc = new Y.Doc();
    doc.getText("code").insert(0, PROBLEMS[problem].starterCode.javascript);
    const room = {
      id,
      code,
      problem,
      doc,
      host: String(req.user._id),
      guest: null,
      waiting: new Map(),
      members: {},
      seats: { host: randomUUID(), guest: randomUUID() },
      clock: roomClock(),
      messages: [],
      bytes: 0,
    };
    scheduleEnd(room);
    rooms.set(id, room);
    codes.set(code, id);
    res.status(201).json({ id, code });
  });

  router.post("/:id/ticket", limit(40), (req, res) => {
    const room = rooms.get(req.params.id);
    if (!room)
      return res.status(404).json({ error: "This room has ended or the invitation is invalid." });
    if (room.host !== req.user._id)
      return res.status(403).json({ error: "Open your guest invitation or return to the original host tab." });
    issueTicket(req, res, room, "host");
  });

  function join(req, res) {
    const room = rooms.get(req.params.id);
    if (!room) return res.status(410).json({ error: "This invitation has expired." });
    if (!req.user.session.visits?.has(room.id))
      return res.status(403).json({ error: "Open your invitation before joining." });
    if (room.guest && room.guest.user !== req.user._id)
      return res.status(403).json({ error: "Both seats in this interview are taken." });
    const name = typeof req.body?.name === "string"
      ? req.body.name.normalize("NFC").trim().replace(/\s+/gu, " ") : "";
    if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’-]{0,47}$/u.test(name))
      return res.status(400).json({ error: "Enter a name of up to 48 characters using letters, numbers or spaces." });
    issueTicket(req, res, room, "guest", name);
  }

  function issueTicket(req, res, room, role, name) {
    const ticket = secret();
    tickets.set(ticket, { room, role, name, user: req.user._id, session: req.user.session });
    setTimeout(() => tickets.delete(ticket), 15000).unref();
    res.set("Cache-Control", "no-store").json({ ticket });
  }

  function notifyHost(room) {
    room.members.host?.emit("requests", Array.from(room.waiting.values(), (s) => ({
      id: s.id, name: s.data.name,
    })));
  }

  function reject(socket, reason) {
    socket.emit("ended", reason);
    socket.disconnect(true);
  }

  function waitForHost(socket) {
    const { room } = socket.data;
    if (room.waiting.size >= 5) return reject(socket, "The waiting room is full. Please try again later.");
    room.waiting.set(socket.id, socket);
    const timer = setTimeout(() => {
      if (room.waiting.has(socket.id)) reject(socket, "Your request timed out. Try joining again.");
    }, 120000).unref();
    socket.once("disconnect", () => {
      clearTimeout(timer);
      if (room.waiting.delete(socket.id)) notifyHost(room);
    });
    socket.emit("waiting");
    notifyHost(room);
  }

  function decide(room, id, allow) {
    const guest = room.waiting.get(id);
    if (!guest?.connected || room.guest) return;
    if (allow !== true) return reject(guest, "The host declined your request.");
    room.guest = { user: guest.data.user, name: guest.data.name };
    room.waiting.delete(id);
    for (const other of room.waiting.values()) reject(other, "Both seats in this interview are taken.");
    notifyHost(room);
    room.members.host.emit("admitted", room.guest.name);
    admit(guest);
  }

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
      if (role === "guest") {
        if (!room.guest) return waitForHost(socket);
        if (room.guest.user !== socket.data.user)
          return reject(socket, "Both seats in this interview are taken.");
      }
      admit(socket);
    });
    server.on("close", () => {
      for (const room of rooms.values()) end(room, "Server stopped.");
      tickets.clear();
    });
    return io;
  }

  function admit(socket) {
    const { room, role } = socket.data;
    const partner = () => room.members[role === "host" ? "guest" : "host"];
    const previous = room.members[role];
    if (previous) {
      previous.emit("ended", "This seat was opened in another tab.");
      previous.disconnect(true);
    }
    room.members[role] = socket;
    if (partner()) room.clock.connected();
    socket.emit("ready", {
      role,
      code: room.code,
      seat: room.seats[role],
      clock: room.clock.snapshot(),
      guestName: room.guest?.name,
      problem: room.problem,
      messages: room.messages,
      iceServers,
      state: Y.encodeStateAsUpdate(room.doc),
      vector: Y.encodeStateVector(room.doc),
    });
    if (partner()) {
      partner().emit("clock", room.clock.snapshot());
      pair(room);
    }
    socket.on("disconnect", () => {
      if (room.members[role] === socket) {
        room.clock.disconnected();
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
    socket.on("probe", (reply) => {
      if (typeof reply === "function") reply(room.clock.snapshot());
    });
    // Large pastes may span packets. Never apply part of a Yjs update.
    // Fragments belong to this socket only and are discarded on disconnect.
    let fragments = [], fragmentBytes = 0;
    socket.on("editPart", (part) => {
      if (!Buffer.isBuffer(part) || !part.length || part.length > maxUpdate ||
          fragments.length >= 43 || room.bytes + fragmentBytes + part.length > 4 * 1024 * 1024)
        return socket.disconnect(true);
      fragments.push(part);
      fragmentBytes += part.length;
    });
    socket.on("edit", (data, ack) => {
      if (!Buffer.isBuffer(data) || !data.length || data.length > maxUpdate) return;
      if (fragments.length) {
        data = Buffer.concat([...fragments, data]);
        fragments = [];
        fragmentBytes = 0;
      }
      room.bytes += data.length;
      if (room.bytes > 4 * 1024 * 1024)
        return end(room, "The shared document reached its edit limit.");
      try {
        Y.applyUpdate(room.doc, data);
        partner()?.emit("edit", data);
        if (typeof ack === "function") ack(true);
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
    socket.on("signal", (target, payload, callId) => {
      if (partner() && partner().id === target && payload && typeof payload === "object" &&
          (callId === undefined || callId === room.callId))
        partner().emit("signal", socket.id, payload, room.callId);
    });
    socket.on("retryCall", (callId) => {
      if (!partner() || callId !== room.callId || Date.now() < room.nextCallRetry) return;
      room.nextCallRetry = Date.now() + 3000;
      pair(room);
    });
    if (role === "host") {
      socket.on("restoreTime", (total) => {
        if (partner() && room.clock.grant(total)) {
          scheduleEnd(room);
          sendClock(room);
        } else socket.emit("clock", room.clock.snapshot());
      });
      socket.on("decision", (id, allow) => decide(room, id, allow));
      socket.on("endRoom", () => end(room, "The host ended this interview."));
      notifyHost(room);
    }
  }
  return { router, attach, join, has: (id) => rooms.has(id), lookup: (code) => codes.get(code) };
}
