import { io } from "socket.io-client";
import * as Y from "yjs";
import { clearExpiredDrafts, roomDraft } from "./roomDraft";

const base = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
export const seatKey = (id) => "talentiq:seat:" + id;

export async function requestRoom(path, getToken, body) {
  const headers = { "Content-Type": "application/json" };
  if (getToken) {
    const token = await getToken();
    if (!token) throw Error("Sign in again to continue.");
    headers.Authorization = "Bearer " + token;
  } else {
    const key = "talentiq:localTab";
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, crypto.randomUUID());
    headers["X-Practice-Tab"] = sessionStorage.getItem(key);
  }
  const response = await fetch(base + "/rooms" + path, {
    method: "POST",
    headers,
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Object.assign(Error("The room server is unavailable."), { status: response.status });
  const data = await response.json();
  if (!response.ok) throw Object.assign(Error(data.error || "Could not open this room."), {
    status: response.status,
  });
  return data;
}

export function connectRoom(id, getToken, update, onMessage, onEnd, guestName) {
  clearExpiredDrafts();
  const draft = roomDraft(id, guestName ? "guest" : "host");
  const doc = new Y.Doc();
  const local = new MediaStream();
  const socket = io(new URL(base, window.location.href).origin, {
    transports: ["websocket"],
    forceNew: true,
    autoConnect: false,
    reconnection: false,
    timeout: 10000,
  });
  let role, iceServers, call;
  let closed = false;
  let synced = false;
  let retryTimer, handshakeTimer, probeTimer, flushTimer, expiryTimer, callTimer;
  let version = 0, failures = 0, sending = false, callRetries = 0;
  let credited = -1;
  const tracks = {};
  const controls = {
    doc,
    local,
    send: (text) => synced && socket.emit("say", text),
    decide: (id, allow) => {
      if (role === "host" && socket.connected) socket.emit("decision", id, allow);
    },
    end: () => synced && socket.emit("endRoom"),
    restoreTime: (total) => {
      if (synced && role === "host") socket.emit("restoreTime", total);
    },
    retryCall: () => {
      if (synced && call) socket.emit("retryCall", call.id);
    },
    retry: () => {
      if (!synced && !closed && !socket.connected) connect();
    },
    toggle,
    close,
  };
  function finish(reason) {
    if (closed) return;
    draft.clear();
    close();
    onEnd(reason);
  }
  function resetNetwork() {
    version++;
    synced = sending = false;
    clearTimeout(retryTimer);
    clearTimeout(handshakeTimer);
    clearTimeout(probeTimer);
    clearTimeout(flushTimer);
    socket.disconnect();
  }
  function close() {
    if (closed) return;
    closed = true;
    window.removeEventListener("offline", offline);
    window.removeEventListener("online", online);
    clearTimeout(expiryTimer);
    resetNetwork();
    stopCall();
    for (const track of local.getTracks()) track.stop();
    socket.removeAllListeners();
    doc.destroy();
  }
  // Socket tickets are single-use. Every attempt needs fresh credentials,
  // including after a temporary failure of the HTTP endpoint itself.
  async function connect() {
    if (closed || synced) return;
    resetNetwork();
    const attempt = version;
    update({ reconnecting: failures > 0, attempt: failures });
    let credentials;
    try {
      credentials = await requestRoom(
        "/" + encodeURIComponent(id) + (guestName ? "/join" : "/ticket"),
        getToken, guestName ? { name: guestName } : undefined,
      );
    } catch (error) {
      if (version !== attempt || closed) return;
      if ([400, 401, 403, 404, 410].includes(error.status)) finish(error.message);
      else interrupted(error.status === 429 ? 15000 : 0);
      return;
    }
    if (version !== attempt || closed) return;
    socket.auth = credentials;
    handshakeTimer = setTimeout(() => interrupted(), 15000);
    socket.connect();
  }
  function interrupted(delay = 0) {
    if (closed) return;
    resetNetwork();
    stopCall();
    failures++;
    update({ online: false, reconnecting: true, waiting: false, requests: [],
      latency: null, attempt: failures, ...draft.status() });
    const backoff = Math.min(8000, 800 * 2 ** Math.min(4, failures - 1));
    retryTimer = setTimeout(connect, delay || backoff);
  }
  function offline() {
    interrupted();
  }
  function online() {
    if (!synced && !socket.connected) connect();
  }
  function clock(time) {
    if (!time || closed) return;
    if (time.credited !== credited) {
      credited = time.credited;
      draft.extend(time.remaining);
    }
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(() => finish("This interview has expired."), time.remaining);
    update({ clock: { ...time, until: performance.now() + time.remaining } });
  }
  function probe() {
    if (!synced) return;
    const attempt = version;
    const start = performance.now();
    socket.timeout(6000).emit("probe", (error, time) => {
      if (attempt !== version) return;
      if (error) return interrupted();
      update({ latency: Math.max(1, Math.round(performance.now() - start)) });
      clock(time);
      probeTimer = setTimeout(probe, 5000);
    });
  }
  function flush() {
    if (!synced || sending || !socket.connected) return;
    const bytes = draft.next();
    if (!bytes) return;
    const attempt = version;
    sending = true;
    // Stay under the transport's 128 KiB limit, even after a large paste.
    const size = 96 * 1024;
    let start = 0;
    while (bytes.length - start > size) {
      socket.emit("editPart", bytes.slice(start, start + size));
      start += size;
    }
    socket.timeout(8000).emit("edit", bytes.slice(start), (error, applied) => {
      if (attempt !== version) return;
      if (error || !applied) return interrupted();
      sending = false;
      draft.acknowledge(bytes);
      update(draft.status());
      flushTimer = setTimeout(flush, 25);
    });
  }
  function stopCall() {
    clearTimeout(callTimer);
    call?.pc?.close();
    call = null;
    if (!closed)
      update({ paired: false, remote: null, remoteVideo: false, remoteAudio: false, connection: "", callFailed: false });
  }
  function mediaStatus() {
    const state = { video: !!tracks.video, audio: !!tracks.audio };
    update(state);
    call?.send({ media: state });
  }
  async function toggle(kind) {
    update({ pending: true, mediaError: "" });
    try {
      const current = tracks[kind];
      if (current) {
        local.removeTrack(current);
        current.stop();
        delete tracks[kind];
      } else {
        const stream = await navigator.mediaDevices.getUserMedia({ [kind]: true });
        const track = stream.getTracks()[0];
        if (closed) {
          track.stop();
          return;
        }
        tracks[kind] = track;
        local.addTrack(track);
        track.onended = () => {
          if (!closed && tracks[kind] === track) toggle(kind);
        };
      }
      if (call?.senders[kind]) await call.senders[kind].replaceTrack(tracks[kind] || null);
    } catch {
      if (!closed)
        update({
          mediaError:
            kind === "video"
              ? "Camera unavailable. Check browser permissions."
              : "Microphone unavailable. Check browser permissions.",
        });
    } finally {
      if (!closed) {
        mediaStatus();
        update({ pending: false });
      }
    }
  }
  function setupCall(target, callId) {
    stopCall();
    update({ paired: true });
    if (typeof RTCPeerConnection === "undefined") {
      update({ connection: "Calls are unavailable in this browser." });
      return;
    }
    const pc = new RTCPeerConnection({ iceServers });
    const remote = new MediaStream();
    const senders = {};
    const send = (payload) => {
      if (synced && call?.pc === pc) socket.emit("signal", target, payload, callId);
    };
    const failure = () => {
      if (call?.pc !== pc) return;
      clearTimeout(callTimer);
      if (callRetries >= 3) {
        update({ connection: "Call unavailable. You can still code and chat.", callFailed: true });
        return;
      }
      update({ connection: "Reconnecting audio and video…" });
      callTimer = setTimeout(() => {
        if (call?.pc !== pc || !synced) return;
        callRetries++;
        controls.retryCall();
        callTimer = setTimeout(failure, 6000);
      }, 3500);
    };
    let queue = Promise.resolve();
    const candidates = [];
    call = {
      id: callId,
      pc,
      target,
      send,
      senders,
      receive(payload) {
        queue = queue
          .then(async () => {
            if (pc !== call?.pc) return;
            if (payload.media)
              update({ remoteVideo: !!payload.media.video, remoteAudio: !!payload.media.audio });
            if (payload.candidate) {
              if (pc.remoteDescription) await pc.addIceCandidate(payload.candidate);
              else candidates.push(payload.candidate);
            }
            if (payload.description?.type === (role === "host" ? "answer" : "offer")) {
              await pc.setRemoteDescription(payload.description);
              for (const candidate of candidates.splice(0)) await pc.addIceCandidate(candidate);
              if (role === "guest") {
                // Send back on the transceivers negotiated by the incoming offer.
                for (const transceiver of pc.getTransceivers()) {
                  const kind = transceiver.receiver.track.kind;
                  transceiver.direction = "sendrecv";
                  senders[kind] = transceiver.sender;
                  if (tracks[kind]) await transceiver.sender.replaceTrack(tracks[kind]);
                }
                await pc.setLocalDescription(await pc.createAnswer());
                send({ description: pc.localDescription });
              }
            }
          })
          .catch(failure);
      },
    };
    update({ remote, connection: "Connecting audio and video…" });
    callTimer = setTimeout(failure, 16000);
    pc.onconnectionstatechange = () => {
      if (pc !== call?.pc) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") failure();
      if (pc.connectionState === "connected") {
        clearTimeout(callTimer);
        callRetries = 0;
        update({ connection: "", callFailed: false });
      }
    };
    pc.ontrack = ({ track }) => remote.addTrack(track);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) send({ candidate: candidate.toJSON() });
    };
    mediaStatus();
    if (role === "host") {
      for (const kind of ["audio", "video"]) {
        senders[kind] = pc.addTransceiver(tracks[kind] || kind, { direction: "sendrecv" }).sender;
      }
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => send({ description: pc.localDescription }))
        .catch(failure);
    }
  }
  socket.on("signal", (from, payload, callId) => {
    if (call?.target === from && call.id === callId) call.receive(payload);
  });
  socket.on("paired", setupCall);
  socket.on("alone", stopCall);
  socket.on("requests", (requests) => update({ requests }));
  socket.on("waiting", () => {
    clearTimeout(handshakeTimer);
    update({ waiting: true, reconnecting: false });
  });
  socket.on("clock", clock);
  socket.on("admitted", (guestName) => update({ guestName }));
  socket.on("ready", (data) => {
    clearTimeout(handshakeTimer);
    role = data.role;
    iceServers = data.iceServers;
    Y.applyUpdate(doc, new Uint8Array(data.state), socket);
    let warning;
    try {
      warning = draft.open(data.seat, data.clock.remaining, doc);
    } catch (error) {
      return finish(error.message);
    }
    clock(data.clock);
    synced = true;
    failures = callRetries = 0;
    if ("serviceWorker" in navigator && !getToken) {
      navigator.serviceWorker.register("/room-reload.js", {
        scope: guestName ? "/join/" : "/interview/",
      }).catch(() => update({ reloadUnavailable: true }));
    } else update({ reloadUnavailable: true });
    update({
      role, code: data.code, problem: data.problem, messages: data.messages, online: true, controls,
      waiting: false, guestName: data.guestName, reconnecting: false, warning, ...draft.status(),
    });
    flush();
    probe();
  });
  doc.on("update", (bytes, origin) => {
    if (origin === socket || origin === draft || closed || !role) return;
    draft.append(bytes);
    update(draft.status());
    if (synced && !sending) {
      clearTimeout(flushTimer);
      flushTimer = setTimeout(flush, 30);
    }
  });
  socket.on("edit", (bytes) => Y.applyUpdate(doc, new Uint8Array(bytes), socket));
  socket.on("message", onMessage);
  socket.on("ended", finish);
  socket.on("disconnect", (reason) => {
    if (reason === "io client disconnect" || closed) return;
    if (reason === "io server disconnect") finish("Room disconnected. Reopen the invitation to try again.");
    else interrupted();
  });
  socket.on("connect_error", () => interrupted());
  window.addEventListener("offline", offline);
  window.addEventListener("online", online);
  connect();
  return close;
}
