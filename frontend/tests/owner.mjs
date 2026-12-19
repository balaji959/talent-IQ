import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:tls";
import { setTimeout as delay } from "node:timers/promises";
import { createOwnerServer } from "../../backend/src/render.js";

// Ephemeral loopback HTTPS endpoint to exercise the production Secure cookie.
const pem = execFileSync(
  process.env.OPENSSL_BIN || "openssl",
  [
    "req",
    "-x509",
    "-nodes",
    "-subj",
    "/CN=localhost",
    "-newkey",
    "rsa:2048",
    "-days",
    "1",
    "-keyout",
    "-",
  ],
  { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true },
);
const password = randomBytes(32).toString("base64");
const publicHost = process.argv.includes("--public");
// Service workers validate certificates outside the page context. Trust just
// this test's ephemeral loopback certificate in the isolated browser process.
const testKey = new X509Certificate(pem).publicKey.export({ type: "spki", format: "der" });
const pin = createHash("sha256").update(testKey).digest("base64");
const tls = createServer({ key: pem, cert: pem }, (stream) =>
  server.emit("connection", stream),
);
tls.listen(0, "127.0.0.1");
await once(tls, "listening");
const url = "https://127.0.0.1:" + tls.address().port;
const server = createOwnerServer({ origin: url, password });
let browser;
const errors = [];
let host, guest;
const button = (page, name) => page.getByRole("button", { name, exact: true });
const capture = async (page, name) => {
  if (process.env.CAPTURE_DIR && page && !page.isClosed() && !page.url().endsWith("/hosts/create"))
    await page.screenshot({
      path: process.env.CAPTURE_DIR + "/" + name + ".png",
      fullPage: true,
    });
};
function syntheticDevices() {
  // Test-only tracks. Never open hardware or speakers.
  // Observe the complete source given to the real local runner. Monaco
  // virtualizes off-screen lines and reuses nodes in arbitrary DOM order.
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (message, ...args) {
    if (typeof message === "string" && message.includes("function twoSum"))
      window.testSource = message;
    return post.call(this, message, ...args);
  };
  if (!navigator.mediaDevices) return;
  // Both peers are local. Keep this test independent of external STUN services.
  const NativePeer = window.RTCPeerConnection;
  window.testPeers = [];
  window.RTCPeerConnection = class extends NativePeer {
    constructor(options) {
      super({ ...options, iceServers: [] });
      window.testPeers.push(this);
    }
  };
  window.tracks = [];
  Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
    value: async (constraints) => {
      let track;
      if (constraints.video) {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 180;
        const ctx = canvas.getContext("2d");
        setInterval(() => {
          ctx.fillStyle = "#29644d";
          ctx.fillRect(0, 0, 320, 180);
          ctx.fillStyle = "white";
          ctx.fillText(String(Date.now()), 32, 30);
        }, 80);
        track = canvas.captureStream(10).getVideoTracks()[0];
      } else {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        const dest = context.createMediaStreamDestination();
        oscillator.connect(dest);
        oscillator.start();
        track = dest.stream.getAudioTracks()[0];
      }
      window.tracks.push(track);
      return new MediaStream([track]);
    },
  });
}
const watch = (page) => {
  page.setDefaultTimeout(18000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("Page error", e.message.slice(0, 120));
  });
  return page;
};
const editor = (page) => page.locator(".monaco-editor .view-lines").first();
const type = async (page, where, source) => {
  await page.locator(".ti-editor").click({ position: { x: 112, y: 46 } });
  await page.keyboard.press("ControlOrMeta+" + where);
  await page.keyboard.insertText(source);
};
const contains = (page, text) =>
  page.waitForFunction(
    (text) => document.querySelector(".view-lines")?.textContent.includes(text),
    text,
  );
const synced = (page) => page.getByText("Synced", { exact: true }).waitFor();
const saved = (page) => page.getByText("Saved in tab", { exact: true }).waitFor();
const pending = (page) => page.evaluate(() =>
  Object.keys(sessionStorage).filter((key) => key.startsWith("talentiq:pending:v1:")).length,
);
async function checkEditors(markers) {
  const sources = [];
  // Wait for acknowledgement of the guest's outstanding batch first.
  for (const page of [guest, host]) {
    await editor(page).waitFor();
    await synced(page);
    await page.evaluate(() => { window.testSource = null; });
    await button(page, "Run code").click();
    await page.waitForFunction(() => !!window.testSource);
    const text = await page.evaluate(() => window.testSource);
    sources.push(text);
    for (const marker of markers) assert.equal(text.split(marker).length - 1, 1, marker);
    await page.getByText("Example output matched").waitFor();
    assert.equal(await pending(page), 0);
  }
  assert.equal(sources[0], sources[1]);
}
async function checkMedia() {
  for (const page of [host, guest]) {
    await page.waitForFunction(() => {
      const remote = document.querySelector('.ti-feed:not(.self) video');
      return (
        document.querySelector('video[aria-label="You"]').videoWidth > 0 &&
        remote.videoWidth > 0 && remote.currentTime > 0 &&
        remote.srcObject.getAudioTracks().some((t) => !t.muted)
      );
    });
  }
}
async function recoveryChecks(outside) {
  const outage = process.argv.includes("--long-outage") ? 45000 : 3500;
  if (!await guest.evaluate(() => !!navigator.serviceWorker?.controller)) {
    console.log("Waiting for scoped reload handler", await guest.evaluate(async () =>
      (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname)));
  }
  await guest.waitForFunction(() => !!navigator.serviceWorker?.controller);
  await host.getByText(/Good ·|Fair ·|Slow ·/).waitFor();
  await outside.setOffline(true);
  await guest.getByText("Connection lost", { exact: true }).waitFor();
  const started = Date.now();
  await host.getByText("Waiting for partner to reconnect").waitFor();
  await guest.locator(".ti-editor").click({ position: { x: 112, y: 46 } });
  for (const key of ["ControlOrMeta+Home", "ArrowDown", "ArrowDown", "End", "Shift+Home"])
    await guest.keyboard.press(key);
  // Insert a complete block. Enter after an opening brace sometimes triggers
  // Monaco's automatic closing brace before the scripted closing brace.
  await guest.keyboard.insertText([
    "const seen = new Map();",
    "  for (let i = 0; i < nums.length; i++) {",
    "    const need = target - nums[i];",
    "    if (seen.has(need)) return [seen.get(need), i];",
    "    seen.set(nums[i], i);",
    "  }",
  ].join("\n"));
  await saved(guest);
  assert.equal(await pending(guest), 1);
  await type(host, "End", "\n// hostOnline");
  await synced(host);
  assert.ok(!(await editor(host).textContent()).includes("seen.has"));
  assert.equal(await guest.getByRole("button", { name: "Send message" }).isDisabled(), true);
  await capture(guest, "editing-offline");
  await delay(Math.max(0, outage - (Date.now() - started)));
  await type(guest, "Home", "// linearTime\n");
  await capture(guest, "still-offline");
  await outside.setOffline(false);
  await host.getByText("2 of 2 connected").waitFor();
  const markers = ["seen.has", "hostOnline", "linearTime", "hostEdit", "guestEdit"];
  await checkEditors(markers);
  await checkMedia();
  assert.equal(await guest.getByRole("button", { name: /^Restore / }).count(), 0);
  const restore = host.getByRole("button", { name: /^Restore / });
  await restore.waitFor();
  const amount = (await restore.innerText()).replace("Restore ", "");
  const [minutes, seconds] = amount.split(":").map(Number);
  assert.ok(minutes * 60 + seconds >= Math.floor(outage / 1000));
  await capture(host, "time-offer");
  await restore.click();
  for (const page of [host, guest]) await page.getByText(amount + " restored").waitFor();
  assert.equal(await restore.count(), 0);
  await capture(guest, "reconnected");
  console.log("Outage", outage / 1000, "seconds. Both editors agree, media resumed, host restored", amount);

  // Reload without any connectivity. The fallback has no editor or private room data.
  await outside.setOffline(true);
  await guest.getByText("Connection lost", { exact: true }).waitFor();
  await type(guest, "Home", "// survivesReload\n");
  await saved(guest);
  await guest.reload({ waitUntil: "domcontentloaded" });
  await guest.getByText("Reconnecting to your room").waitFor();
  assert.equal(await guest.locator(".monaco-editor").count(), 0);
  assert.equal(await pending(guest), 1);
  await capture(guest, "offline-refresh");
  await type(host, "End", "\n// duringReload");
  await synced(host);
  await outside.setOffline(false);
  await guest.getByText("2 of 2 connected").waitFor();
  await checkEditors([...markers, "survivesReload", "duringReload"]);
  await capture(guest, "draft-restored");
  assert.equal(await guest.evaluate(() => window.tracks.length), 0);
  await button(guest, "Start video").click();
  await button(guest, "Unmute").click();
  await checkMedia();
  console.log("Offline refresh recovered guest edits, cleared pending data and kept devices off until requested.");
}
try {
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined,
    // Both test peers run on this machine, including on hosts without a LAN.
    args: ["--use-fake-device-for-media-stream", "--mute-audio", "--allow-loopback-in-peer-connection",
      "--ignore-certificate-errors-spki-list=" + pin],
  });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 850 },
  });
  await context.addInitScript(syntheticDevices);
  host = watch(await context.newPage());
  await host.goto(url);
  await host.getByText("Owner sign-in").waitFor();
  await capture(host, "render-login");
  if (publicHost) {
    await host.getByRole("link", { name: "Create host ID" }).click();
    await host.getByLabel("Your name").fill("Priya R");
    await button(host, "Create host ID").click();
    const code = await host.getByLabel("Private host code").inputValue();
    assert.ok(code.startsWith("TIQ-"));
    await host.getByRole("link", { name: "Open dashboard" }).click();
    await host.getByText("Priya R", { exact: true }).waitFor();
    await button(host, "Sign out").click();
    await host.getByRole("link", { name: "Sign in", exact: true }).click();
    await host.getByLabel("Your name").fill("Priya R");
    await host.getByLabel("Private host code").fill(code);
    await button(host, "Sign in").click();
    await host.getByText("Priya R", { exact: true }).waitFor();
    console.log("Public host ID creation and repeat sign-in passed.");
  } else {
    await host.getByRole("link", { name: "Owner sign-in" }).click();
    await host.getByLabel("Password").fill(password);
    await button(host, "Sign in").click();
  }
  await host.getByText("Practice dashboard").waitFor();
  await capture(host, "pair-dashboard");
  await host.getByRole("link", { name: "Create room" }).click();
  await button(host, "Create room").click();
  await editor(host).waitFor();
  await host.getByText("Waiting for partner").waitFor();
  await button(host, "Copy invite link").waitFor();
  const invite = await host.getByText("Open guest tab").getAttribute("href");
  assert.ok(invite.startsWith(url + "/join/"));
  // Give only the temporary loopback origin access to the synthetic device.
  // Chromium can then resolve peer candidates without multicast DNS.
  await context.grantPermissions(["clipboard-read", "clipboard-write", "microphone"], { origin: url });
  await button(host, "Copy invite link").click();
  await button(host, "Copied").waitFor();
  assert.equal(await host.evaluate(() => navigator.clipboard.readText()), invite);
  await capture(host, "room-alone");
  const outside = await browser.newContext({ viewport: {width: 390, height: 820} });
  await outside.grantPermissions(["microphone"], { origin: url });
  await outside.addInitScript(syntheticDevices);
  guest = watch(await outside.newPage());
  if (publicHost) {
    const code = await host.locator(".ti-share-code strong").innerText();
    assert.match(code, /^[A-F0-9]{5}-[A-F0-9]{5}$/);
    await guest.goto(url);
    await capture(guest, "guest-mobile");
    assert.equal(await guest.evaluate(() => document.documentElement.scrollWidth), 390);
    await guest.getByLabel("Room code or invite link").fill(code.toLowerCase());
    await button(guest, "Join room").click();
    await guest.waitForURL(invite);
    const admin = watch(await context.newPage());
    await admin.setViewportSize({ width: 375, height: 840 });
    await admin.goto(url + "/dashboard");
    await admin.getByText(code).waitFor();
    await capture(admin, "admin-mobile");
    assert.equal(await admin.evaluate(() => document.documentElement.scrollWidth), 375);
    await admin.close();
    console.log("Mobile room code and host admin passed.");
  } else await guest.goto(invite);
  await guest.getByLabel("Your name").fill("Ada Patel");
  await capture(guest, "guest-invite");
  await button(guest, "Join interview").click();
  await guest.getByText("Waiting for approval").waitFor();
  await host.getByText("Ada Patel").waitFor();
  assert.equal(await guest.locator(".monaco-editor").count(), 0);
  assert.equal(await guest.getByLabel("Message", { exact: true }).count(), 0);
  await capture(host, "admit");
  await button(host, "Decline").click();
  await guest.getByText("The host declined your request.").waitFor();
  await button(guest, "Back to invitation").click();
  await button(guest, "Join interview").click();
  await guest.getByText("Waiting for approval").waitFor();
  await button(guest, "Cancel request").click();
  await button(host, "Admit").waitFor({ state: "hidden" });
  await button(guest, "Join interview").click();
  await guest.getByText("Waiting for approval").waitFor();
  await guest.setViewportSize({width: 1280, height: 850});
  await host.reload();
  await button(host, "Admit").click();
  await editor(guest).waitFor();
  for (const page of [host, guest]) {
    await page.getByText("2 of 2 connected").waitFor();
    assert.equal(await page.evaluate(() => window.tracks.length), 0);
  }
  console.log("Host and invited tab connected. No hardware requested.");
  const third = watch(await outside.newPage());
  await third.goto(url + "/dashboard");
  await third.getByText("Owner sign-in").waitFor();
  await third.goto(invite);
  await third.getByLabel("Your name").fill("Ada Patel");
  await button(third, "Join interview").click();
  await third.getByText("Both seats in this interview are taken.").waitFor();
  assert.equal(await third.locator(".monaco-editor").count(), 0);
  await third.close();
  console.log("Third visitor blocked");
  const message = "Try a hash map & handle duplicates.";
  await guest.getByLabel("Message", { exact: true }).fill(message);
  await button(guest, "Send message").click();
  await host.getByText(message).waitFor();
  await Promise.all([
    type(host, "Home", "//hostEdit\n"),
    type(guest, "End", "\n//guestEdit"),
  ]);
  for (const page of [host, guest]) {
    await contains(page, "hostEdit");
    await contains(page, "guestEdit");
  }
  await button(guest, "Run code").click();
  await guest.getByText("Output differs").waitFor();
  await guest.reload();
  await guest.getByText(message).waitFor();
  await contains(guest, "guestEdit");
  await contains(guest, "hostEdit");
  await host.getByText("2 of 2 connected").waitFor();
  console.log("Chat, simultaneous edits, code run, reload and rejoin OK");
  await capture(host, "room");
  for (const page of [host, guest]) {
    await button(page, "Start video").click();
    await button(page, "Stop video").waitFor();
    await button(page, "Unmute").click();
    await button(page, "Mute").waitFor();
  }
  await checkMedia();
  await recoveryChecks(outside);
  await button(host, "Stop video").click();
  await host.waitForFunction(() => window.tracks[0].readyState === "ended");
  await guest.setViewportSize({ width: 375, height: 800 });
  await capture(guest, "room-mobile");
  assert.equal(
    await guest.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  assert.equal(await button(guest, "End room").count(), 0);
  console.log(
    "Bidirectional synthetic media, camera stop and mobile layout OK",
  );
  await button(host, "End room").click();
  await button(host, "End for both").click();
  for (const page of [host, guest]) {
    await page.getByText("The host ended this interview.").waitFor();
    assert.equal(await pending(page), 0);
    assert.ok(
      await page.evaluate(() =>
        window.tracks.every((t) => t.readyState === "ended"),
      ),
    );
  }
  assert.equal((await guest.goto(invite)).status(), 410);
  await guest.getByText("Invitation expired").waitFor();
  await host.getByRole("link", { name: "Back to dashboard" }).click();
  if (publicHost) {
    await host.getByRole("link", { name: "Create room" }).click();
    await button(host, "Create room").click();
    await button(host, "Copy invite link").waitFor();
    const second = await host.getByText("Open guest tab").getAttribute("href");
    await host.goto(url + "/dashboard");
    await button(host, "End room").click();
    await button(host, "End for both").click();
    await button(host, "End room").waitFor({ state: "hidden" });
    assert.equal((await guest.goto(second)).status(), 410);
    console.log("Dashboard close invalidated the second invite.");
  }
  await button(host, "Sign out").click();
  await host.getByText("Owner sign-in").waitFor();
  await host.goto(url + "/dashboard");
  await host.getByText("Owner sign-in").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Host approval, isolated guest, decline, cancel, expired room and logout passed.",
  );
} catch (e) {
  for (const page of [host, guest]) {
    if (!page || page.isClosed()) continue;
    console.log("Synthetic editor input:", await page.evaluate(() => window.testSource).catch(() => null));
    console.log("Media diagnostics:", await page.evaluate(async () =>
      Promise.all((window.testPeers || []).map(async (pc) => {
        const stats = pc.connectionState === "closed" ? [] : [...(await pc.getStats()).values()];
        return {
          connection: pc.connectionState, gathering: pc.iceGatheringState,
          signaling: pc.signalingState,
          candidates: stats.filter(s => s.type.endsWith("-candidate")).map(s => s.type),
          pairs: stats.filter(s => s.type === "candidate-pair").map(s => s.state),
        };
      }))
    ).catch(() => "unavailable"));
  }
  for (const page of [host, guest])
    if (page && !page.isClosed())
      console.log(
        await page.evaluate(() =>
          [...document.querySelectorAll("video")].map((el) => [
            el.videoWidth,
            el.paused,
            el.currentTime,
            el.srcObject?.getTracks().map((t) => t.kind + "-" + t.muted),
          ]),
        ),
      );
  await capture(host, "failure-host");
  await capture(guest, "failure-guest");
  throw e;
} finally {
  await browser?.close();
  server.close();
  tls.close();
}
