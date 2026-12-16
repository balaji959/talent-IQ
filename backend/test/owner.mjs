import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { createOwnerServer } from "../src/render.js";

test("Owner access covers the UI, APIs, origin checks, sign-out and room membership", async (t) => {
  const origin = "https://example.onrender.com";
  const password = randomBytes(32).toString("base64");
  assert.throws(() => createOwnerServer({ origin }));
  assert.throws(() =>
    createOwnerServer({ origin: "http://example.org", password }),
  );
  const server = createOwnerServer({ origin, password });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (path, body, headers = {}) =>
    fetch(base + path, {
      method: "POST",
      redirect: "manual",
      headers: { origin, ...headers },
      body,
    });
  assert.equal((await fetch(base + "/health")).status, 200);
  for (const path of ["/dashboard", "/problem/two-sum", "/interview", "/"]) {
    const doc = await (await fetch(base + path)).text();
    assert.ok(doc.includes("Owner sign-in") && !doc.includes("/assets/"));
  }
  assert.equal((await fetch(base + "/assets/anything.js")).status, 401);
  assert.equal((await post("/api/rooms", "{}")).status, 401);
  assert.equal(
    (
      await post("/sign-in", new URLSearchParams({ password }), {
        origin: "https://other.example.org",
      })
    ).status,
    403,
  );
  assert.equal(
    (await post("/sign-in", new URLSearchParams({ password: "incorrect" })))
      .status,
    401,
  );
  const login = await post(
    "/sign-in",
    new URLSearchParams({ password, next: "//other.example.org" }),
  );
  assert.equal(login.status, 303);
  assert.equal(login.headers.get("location"), "/dashboard");
  const header = login.headers.get("Set-Cookie");
  assert.match(header, /HttpOnly/);
  assert.match(header, /Secure/);
  assert.match(header, /SameSite=Lax/);
  assert.ok(!header.includes(password));
  const cookie = header.split(";")[0];
  const headers = {
    cookie,
    "X-Practice-Tab": randomUUID(),
    "Content-Type": "application/json",
  };
  assert.match(
    await (await fetch(base + "/dashboard", { headers })).text(),
    /\/assets\//,
  );
  const room = await post(
    "/api/rooms",
    JSON.stringify({ problem: "two-sum" }),
    headers,
  );
  assert.equal(room.status, 201);
  const path = "/api/rooms/" + (await room.json()).id + "/ticket";
  assert.equal((await post(path, "{}", headers)).status, 200);
  assert.equal(
    (await post(path, "{}", { ...headers, "X-Practice-Tab": randomUUID() }))
      .status,
    200,
  );
  assert.equal(
    (await post(path, "{}", { ...headers, "X-Practice-Tab": randomUUID() }))
      .status,
    403,
  );
  assert.equal((await post("/sign-out", "", { cookie })).status, 303);
  assert.equal((await post(path, "{}", headers)).status, 401);
});
