# Talent IQ

Practice a JavaScript interview with one partner in a shared editor. Run examples, chat, turn on audio or video and recover unsent edits after a connection drop.

[Open Talent IQ](https://talent-iq-balaji959-rrvb.onrender.com/) · [Join a room](https://talent-iq-balaji959-rrvb.onrender.com/join)

## Host or join

1. Choose **Create host ID**, enter your name and save the exact name and private host code in a password manager. The code is shown once. Use **Sign in** to return on another device.
2. Choose **Open dashboard** → **Create room**, select a problem and confirm. Your dashboard shows your own active rooms. Each host ID can have four open at a time.
3. Share the **room code** or **invite link** privately with your partner. Keep the longer private host code secret. Anyone with that code and your name can access your host ID.
4. Guests can follow the link or enter the room code on the homepage. Enter a name and choose **Join interview**. Guests don’t need accounts.
5. Hosts should verify who is waiting before choosing **Admit**. Names are self-reported. **End room** closes the session for both people and expires the invitation.

There is no email recovery. If you lose a host code, create a fresh ID. A matching name alone won’t reopen the old rooms. Signing out ends the current browser session. A host code can be reused and cannot be revoked individually in this edition.

This guide covers the [talent-iq-render branch](https://github.com/balaji959/talent-IQ/tree/talent-iq-render). The default branch has a different setup.

## Try the room checks locally

Use Node.js 24 with npm. From the root of this source tree, run

```sh
npm ci
npm run build
npm run test:rooms
```

The build installs the frontend dependencies from their lockfile. The checks start temporary local servers, exercise separate host, owner and guest sessions, and verify ID continuity across server restarts without a Render account, API keys or a real password.

To test the browser flow, install OpenSSL and a Playwright browser. Run these commands from the same root.

```sh
npm --prefix frontend exec -- playwright install chromium
npm run test:home
npm run test:browser
npm run test:hosts
```

Set `OPENSSL_BIN` to the OpenSSL executable if it is missing from PATH. For an existing Edge installation, set `PLAYWRIGHT_BROWSER_CHANNEL=msedge` instead of installing Chromium. The room tests use temporary loopback HTTPS servers and synthetic audio and video. They never need a real interview invitation. After setup, `npm test` runs all suites.

The homepage demo runs the displayed Two Sum example locally. Its controls change the illustrated preview without requesting camera or microphone permission. The fonts are self-hosted under the [Geist](backend/welcome/geist-LICENSE.txt) and [Geist Mono](backend/welcome/geist-mono-LICENSE.txt) licenses.

## Run an instance with public host registration

Use an HTTPS host that forwards WebSocket upgrades to a single Node process. The supplied [Render configuration](render.yaml) describes the build, start command and health endpoint. Choose a unique service name and point it to the branch containing this version in your own repository.

| Setting | Value |
| --- | --- |
| Build command | `npm ci --omit=dev && npm run build` |
| Start command | `npm start` |
| `OWNER_PASSWORD` | Generate a unique random secret of at least 24 characters in the hosting dashboard. |
| `HOST_CODE_SECRET` | Generate a separate random secret with at least 32 characters. Keep it stable across releases. Changing it invalidates every issued host code. |
| `RENDER_EXTERNAL_URL` | The exact public HTTPS origin, with no path or trailing slash. Use the platform value when available. |
| `PORT` | The internal HTTP port assigned by the host. The default is 10000. |
| Health check | `GET /health` returns `ok`. |

Keep `VITE_CLERK_PUBLISHABLE_KEY` and `VITE_API_BASE_URL` unset for the bundled host and guest flow. The app expects TLS termination and one trusted reverse proxy. A plain HTTP app URL does not meet its secure-cookie requirements.

The separate `/owner` sign-in preserves the original owner password and tab-specific rooms. It does not list other hosts’ rooms. Public host identity uses a random ID and a server signature bound to the chosen name. The server uses an HTTP-only session cookie after sign-in. No external account or database is needed.

## What happens when a connection drops

**Keep the same tab open and continue typing.** When the connection drops, an amber notice shows whether the tab saved your changes. Chat pauses. The client retries automatically with fresh room credentials. Choose **Retry now** to try sooner. The network reading is a round trip to the room server, measured every five seconds. Good is below 150 ms, Fair is below 400 ms and Slow is 400 ms or more. It does not measure call quality.

**Saved in tab** means this tab holds pending changes. **Synced** means the room server has acknowledged the edits. Monaco and Yjs merge concurrent changes. On rejoining, read any lines that both people edited before running the solution. Text synchronization cannot resolve contradictory intentions.

- Each pending update is kept in session storage for this room and role. Restoring it requires the server to confirm the same admitted seat. Acknowledged edits are removed. If the tab reports a storage problem, copy your work before refreshing.
- On supported HTTPS browsers, a small service worker handles room navigation during outages. An offline refresh temporarily shows a reconnect screen. It checks server health and reloads the room when reachable. No private pages, chat, or credentials are cached by the worker. If automatic reload is unavailable, reopen the same URL in the original tab once connected.
- Keeping the room open allows active media tracks to reconnect automatically. A full reload resets the microphone and camera to off. Use **Retry call** if automatic retries fail.
- Once both people return, the host can restore the full seconds when at least one seat was disconnected. The server excludes the initial waiting period, counts overlaps once and caps added time at 30 minutes per room. The room must still be active. Time is measured from when the server notices a disconnect.
- Pending changes expire with the room. An observed end or refusal clears the draft. If a tab is unreachable, removal happens when it learns the room has closed or when expired drafts are checked on the next room connection. Closing the tab, clearing storage, changing browsers or losing the server session can prevent recovery.

### Reproduce the outage

After the browser setup above, run `npm run test:recovery` for a 45-second guest outage. The [browser test](frontend/tests/owner.mjs) types a solution offline, edits concurrently on the host, compares both complete runner inputs and checks the output, media and timer. It also refreshes the guest tab during a second outage. `npm test` runs a shorter version. Set `CAPTURE_DIR` to an existing private directory for local test screenshots. Some screenshots contain temporary invitation links.

The [room tests](backend/test/reconnect.mjs) also check repeated updates, large pastes, host-only time restoration and invitation expiry. The [draft tests](frontend/tests/drafts.mjs) cover room and seat isolation, deletes, expiry and storage limits.

## Operating limits

- One host and one admitted guest can participate. Sessions, live code and chat are held in server memory. Rooms expire after two hours plus any approved extension and disappear on a server restart. The existing total limit is 4 MiB of edit updates per room.
- Individual practice drafts use browser storage keyed by host ID. Signing out leaves those drafts on the device. Avoid sensitive code on shared devices. Shared interview code has a separate lifecycle.
- The JavaScript runner uses QuickJS in a web worker. It compares example output and does not grade hidden cases.
- WebRTC media goes directly between browsers. The deployed configuration uses a STUN service and has no TURN relay. Some networks may block calls even when chat works.

## Maintenance

[balaji959](https://github.com/balaji959) maintains this edition. See [CONTRIBUTING.md](CONTRIBUTING.md) for reproduction steps and review guidelines. The source in this edition is covered by the [MIT license](LICENSE). Third-party dependencies keep their own licenses.
