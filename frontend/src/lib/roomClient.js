import { io } from "socket.io-client";
import * as Y from "yjs";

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
    throw Error("The room server is unavailable. Please refresh and try again.");
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Could not open this room.");
  return data;
}

export function connectRoom(id, getToken, update, onMessage, onEnd, guestName) {
  const doc = new Y.Doc();
  const local = new MediaStream();
  const socket = io(new URL(base, window.location.href).origin, {
    transports: ["websocket"],
    forceNew: true,
    autoConnect: false,
    reconnectionAttempts: 6,
    auth: async (done) => {
      try {
        const credentials = await requestRoom(
          "/" + encodeURIComponent(id) + (guestName ? "/join" : "/ticket"),
          getToken,
          guestName ? { name: guestName } : undefined,
        );
        if (!closed) done(credentials);
      } catch (error) {
        finish(error.message);
      }
    },
  });
  let role, iceServers, call;
  let closed = false;
  let synced = false;
  let connectedOnce = false;
  const tracks = {};
  const controls = {
    doc,
    local,
    send: (text) => socket.emit("say", text),
    decide: (id, allow) => {
      if (role === "host" && socket.connected) socket.emit("decision", id, allow);
    },
    end: () => socket.emit("endRoom"),
    toggle,
    close,
  };
  function finish(reason) {
    if (closed) return;
    close();
    onEnd(reason);
  }
  function close() {
    closed = true;
    stopCall();
    for (const track of local.getTracks()) track.stop();
    socket.removeAllListeners();
    socket.disconnect();
    doc.destroy();
  }
  function stopCall() {
    call?.pc?.close();
    call = null;
    if (!closed)
      update({ paired: false, remote: null, remoteVideo: false, remoteAudio: false, connection: "" });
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
  function setupCall(target) {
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
      if (call?.pc === pc) socket.emit("signal", target, payload);
    };
    const failure = () => {
      if (call?.pc === pc) update({ connection: "Call unavailable. You can still code and chat." });
    };
    let queue = Promise.resolve();
    const candidates = [];
    call = {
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
    pc.onconnectionstatechange = () => {
      if (pc !== call?.pc) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") failure();
      if (pc.connectionState === "connected") update({ connection: "" });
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
  socket.on("signal", (from, payload) => {
    if (call?.target === from) call.receive(payload);
  });
  socket.on("paired", setupCall);
  socket.on("alone", stopCall);
  socket.on("requests", (requests) => update({ requests }));
  socket.on("waiting", () => update({ waiting: true }));
  socket.on("admitted", (guestName) => update({ guestName }));
  socket.on("ready", (data) => {
    role = data.role;
    iceServers = data.iceServers;
    Y.applyUpdate(doc, new Uint8Array(data.state), socket);
    // On reconnect, merge any local edits the server had not acknowledged.
    if (connectedOnce) socket.emit("edit", Y.encodeStateAsUpdate(doc, new Uint8Array(data.vector)));
    connectedOnce = synced = true;
    update({
      role, problem: data.problem, messages: data.messages, online: true, controls,
      waiting: false, guestName: data.guestName,
    });
  });
  doc.on("update", (bytes, origin) => {
    if (origin !== socket && synced) socket.emit("edit", bytes);
  });
  socket.on("edit", (bytes) => Y.applyUpdate(doc, new Uint8Array(bytes), socket));
  socket.on("message", onMessage);
  socket.on("ended", finish);
  socket.on("disconnect", (reason) => {
    synced = false;
    stopCall();
    update({ online: false, waiting: false, requests: [] });
    if (reason === "io server disconnect")
      finish("Room disconnected. Reopen the invitation to try again.");
  });
  socket.on("connect_error", () => {
    if (!socket.active) finish("Could not connect. Reopen the invitation.");
  });
  socket.io.on("reconnect_failed", () =>
    finish("Connection lost. Reopen the invitation to reconnect."),
  );
  socket.connect();
  return close;
}
