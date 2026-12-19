import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { createOwnerServer } from "../src/render.js";

const origin = "https://talent.example.com";
const secret = () => randomBytes(48).toString("base64url");
const cookie = (response) => response.headers.get("set-cookie").split(";")[0];
async function launch(t, hostSecret) {
  const password = secret();
  const server = createOwnerServer({ origin, password, hostSecret });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const get = (path, session = "") => fetch(base + path, { headers: { cookie: session } });
  const post = (path, data, session = "", source = origin) => {
    const headers = { origin: source, cookie: session, "X-Practice-Tab": randomUUID() };
    const api = path.startsWith("/api/");
    if (api) headers["Content-Type"] = "application/json";
    return fetch(base + path, {
      method: "POST", redirect: "manual", headers,
      body: api ? JSON.stringify(data) : new URLSearchParams(data),
    });
  };
  const register = async (name) => {
    const page = await post("/hosts/create", { name });
    assert.equal(page.status, 200);
    assert.match(page.headers.get("cache-control"), /no-store/);
    assert.match(page.headers.get("set-cookie"), /^__Host-talent-host=.*HttpOnly.*Secure/);
    const code = (await page.text()).match(/>(TIQ-[\w-]+\.[\w-]+)<\/textarea>/)[1];
    return { code, session: cookie(page) };
  };
  return { get, post, register, password };
}

test("same-name hosts have separate rooms, invite codes, admission and admin rights", async (t) => {
  const { get, post, register, password } = await launch(t, secret());
  assert.equal((await post("/hosts/create", { name: "A" }, "", "https://elsewhere.example")).status, 403);
  for (const name of ["", "Owner", "<script>", "a".repeat(49)])
    assert.equal((await post("/hosts/create", { name })).status, 400);
  const name = "प्रिया M";
  const a = await register(name);
  const b = await register(name);
  const me = async (who) => (await get("/api/me", who)).json();
  const mine = async (who) => (await (await post("/api/rooms/mine", {}, who)).json()).rooms;
  const userA = await me(a.session);
  assert.equal(userA.displayName, name);
  assert.notEqual(userA.userId, (await me(b.session)).userId);
  assert.ok(!JSON.stringify(userA).includes(a.code));
  const owner = cookie(await post("/sign-in", { password }));
  const create = () => post("/api/rooms", { problem: "two-sum" }, a.session);
  const room = await (await create()).json();
  assert.match(room.code, /^[0-9A-F]{10}$/);
  const path = "/api/rooms/" + room.id;
  const link = "/join/" + room.id;
  for (const other of [b.session, owner]) {
    assert.deepEqual(await mine(other), []);
    assert.equal((await post(path + "/ticket", {}, other)).status, 403);
    assert.equal((await post(path + "/close", {}, other)).status, 404);
  }
  assert.equal((await mine(a.session))[0].id, room.id);
  for (const invite of [room.code.toLowerCase(), room.code.slice(0,5) + "-" + room.code.slice(5), origin + link]) {
    const res = await post("/join", { invite });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), link);
  }
  for (const invite of ["https://other.example" + link, "", a.code])
    assert.equal((await post("/join", { invite })).status, 404);
  const guest = cookie(await get(link));
  assert.equal((await get("/api/me", guest)).status, 401);
  assert.equal((await post(path + "/close", {}, guest)).status, 401);
  assert.equal((await post(path + "/join", { name: "Guest" }, guest)).status, 200);
  await post("/sign-out", {}, a.session);
  assert.equal((await get("/api/me", a.session)).status, 401);
  const again = cookie(await post("/hosts/login", { name, code: a.code }));
  assert.equal((await mine(again))[0].id, room.id);
  assert.equal((await post(path + "/ticket", {}, again)).status, 200);
  assert.equal((await post(path + "/close", {}, again)).status, 200);
  assert.equal((await get(link)).status, 410);
  assert.equal((await post("/join", { invite: room.code })).status, 404);
  for (let i = 0; i < 4; i++)
    assert.equal((await post("/api/rooms", { problem: "two-sum" }, again)).status, 201);
  assert.equal((await post("/api/rooms", { problem: "two-sum" }, again)).status, 409);
});

test("a reusable sign-in survives a fresh process with the same key but a session does not", async (t) => {
  const key = secret();
  const name = "Jo García";
  const first = await launch(t, key);
  const { session, code } = await first.register(name);
  const account = await (await first.get("/api/me", session)).json();
  const second = await launch(t, key);
  assert.equal((await second.get("/api/me", session)).status, 401);
  const ok = await second.post("/hosts/login", { name: " Jo   García ", code });
  assert.equal(ok.status, 303);
  assert.deepEqual(await (await second.get("/api/me", cookie(ok))).json(), account);
  for (const wrong of [{ name: "Jo", code }, { name, code: code.slice(0, -1) + "!" }, { name, code: account.userId }])
    assert.equal((await second.post("/hosts/login", wrong)).status, 401);
  const third = await launch(t, secret());
  assert.equal((await third.post("/hosts/login", { name, code })).status, 401);
});
