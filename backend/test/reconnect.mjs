import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { createRequire } from "node:module";
import * as Y from "yjs";
import { createOwnerServer } from "../src/render.js";

// Resolve the browser client's existing dependency while sharing the server's Yjs instance.
const frontend = createRequire(new URL("../../frontend/package.json", import.meta.url));
const { io } = frontend("socket.io-client");

// Exercise the real server with two independent sessions. This checks the
// protocol and in-memory document, not a browser's offline storage or media.
test("an admitted guest reconnects, merges pending edits once and cannot rejoin a closed room",
  { timeout: 20000 }, async (t) => {
    const origin = "https://practice.example";
    const password = randomBytes(32).toString("hex");
    const server = createOwnerServer({ origin, password });
    const sockets = [];
    const docs = [];
    t.after(() => {
      sockets.forEach((socket) => socket.disconnect());
      docs.forEach((doc) => doc.destroy());
      server.close();
      server.closeAllConnections();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port;
    const wait = async (socket, event) =>
      (await once(socket, event, { signal: AbortSignal.timeout(5000) }))[0];
    const post = async (path, headers, body, expected = 200) => {
      const res = await fetch(base + path, {
        method: "POST", headers, body: JSON.stringify(body),
      });
      assert.equal(res.status, expected, path);
      return res.json();
    };
    function session(response) {
      return {
        origin, cookie: response.headers.get("set-cookie").split(";")[0],
        "X-Practice-Tab": randomUUID(), "Content-Type": "application/json",
      };
    }
    function connect(headers, auth) {
      const socket = io(base, {
        transports: ["websocket"], reconnection: false, forceNew: true,
        autoConnect: false, auth, extraHeaders: { origin, cookie: headers.cookie },
      });
      sockets.push(socket);
      return socket;
    }
    const login = await fetch(base + "/sign-in", {
      method: "POST", headers: { origin }, body: new URLSearchParams({ password }),
      redirect: "manual",
    });
    assert.equal(login.status, 303);
    const owner = session(login);
    const { id } = await post("/api/rooms", owner, { problem: "two-sum" }, 201);
    const path = "/api/rooms/" + id;
    const guest = session(await fetch(base + "/join/" + id));
    const join = () => post(path + "/join", guest, { name: "Test Guest" });
    const host = connect(owner, await post(path + "/ticket", owner, {}));
    const firstReady = wait(host, "ready");
    host.connect();
    const first = await firstReady;
    const makeDoc = (snapshot) => {
      const doc = new Y.Doc();
      docs.push(doc);
      Y.applyUpdate(doc, new Uint8Array(snapshot.state));
      return doc;
    };
    const hostDoc = makeDoc(first);
    const guestSocket = connect(guest, await join());
    const pending = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Missing admission request")), 5000);
      host.on("requests", (requests) => {
        if (requests.length) {
          clearTimeout(timer);
          resolve(requests[0].id);
        }
      });
    });
    guestSocket.connect();
    const admitted = wait(guestSocket, "ready");
    host.emit("decision", await pending, true);
    const guestDoc = makeDoc(await admitted);
    const readTime = (socket) => socket.timeout(3000).emitWithAck("probe");
    guestSocket.emit("restoreTime", 120000);
    assert.equal((await readTime(guestSocket)).credited, 0);
    const code = (doc) => doc.getText("code");
    const original = code(hostDoc).toString();
    assert.equal(code(guestDoc).toString(), original);
    const alone = wait(host, "alone");
    guestSocket.disconnect();
    await alone;
    await new Promise((resolve) => setTimeout(resolve, 1050));

    // Model a pending local update that had not reached the server.
    const prefix = "// host changed line one\n";
    const suffix = "\n// pending guest change";
    code(guestDoc).insert(code(guestDoc).length, suffix);
    code(hostDoc).insert(0, prefix);
    host.emit("edit", Y.encodeStateAsUpdate(hostDoc, new Uint8Array(first.vector)));
    const barrier = wait(host, "message");
    host.emit("say", "host update sent");
    await barrier;

    const resumed = connect(guest, await join());
    const ready = wait(resumed, "ready");
    resumed.connect();
    const snapshot = await ready;
    const credit = snapshot.clock.available;
    assert.ok(credit >= 1000);
    resumed.emit("restoreTime", credit);
    assert.equal((await readTime(resumed)).credited, 0);
    host.emit("restoreTime", credit + 1000);
    assert.equal((await readTime(host)).credited, 0);
    const received = wait(resumed, "clock");
    host.emit("restoreTime", credit);
    assert.equal((await received).credited, credit);
    host.emit("restoreTime", credit);
    assert.equal((await readTime(host)).credited, credit);
    assert.equal(snapshot.messages.at(-1).text, "host update sent");
    Y.applyUpdate(guestDoc, new Uint8Array(snapshot.state));
    const delta = Y.encodeStateAsUpdate(guestDoc, new Uint8Array(snapshot.vector));
    const expected = prefix + original + suffix;
    assert.equal(code(guestDoc).toString(), expected);
    for (let i = 0; i < 2; i++) {
      const relayed = wait(host, "edit");
      const acknowledged = resumed.timeout(3000).emitWithAck("edit", delta);
      Y.applyUpdate(hostDoc, new Uint8Array(await relayed));
      assert.equal(await acknowledged, true);
      assert.equal(code(hostDoc).toString(), expected);
    }
    const disconnected = wait(host, "alone");
    resumed.disconnect();
    await disconnected;
    const fresh = connect(guest, await join());
    const loaded = wait(fresh, "ready");
    fresh.connect();
    assert.equal(code(makeDoc(await loaded)).toString(), expected);
    const large = "//" + "z".repeat(140000);
    const before = Y.encodeStateVector(hostDoc);
    code(hostDoc).insert(0, large);
    const largeDelta = Y.encodeStateAsUpdate(hostDoc, before);
    const complete = wait(fresh, "edit");
    host.emit("editPart", largeDelta.slice(0, 90000));
    assert.equal(await host.timeout(3000).emitWithAck("edit", largeDelta.slice(90000)), true);
    assert.deepEqual(new Uint8Array(await complete), largeDelta);
    const ended = wait(fresh, "ended");
    host.emit("endRoom");
    await ended;
    assert.equal((await fetch(base + "/join/" + id)).status, 410);
  });
