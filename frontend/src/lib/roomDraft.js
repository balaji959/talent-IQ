import * as Y from "yjs";

const prefix = "talentiq:pending:v1:";
const maxAge = 150 * 60 * 1000;
const encode = (bytes) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
};
const decode = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

// Persist only local edits awaiting acknowledgement. Never store a ticket,
// password, message history, or the other participant's document snapshot.
export function roomDraft(id, role, storage = window.sessionStorage) {
  const key = prefix + role + ":" + id;
  let seat, expires, active = null, queued = null;
  let saved = true;
  function clear() {
    active = queued = null;
    try { storage.removeItem(key); } catch { /* No usable tab storage. */ }
  }
  function checkpoint() {
    if (!active && !queued) {
      clear();
      saved = true;
      return;
    }
    try {
      const updates = [active, queued].filter(Boolean).map(encode);
      storage.setItem(key, JSON.stringify({ seat, expires, updates }));
      saved = true;
    } catch {
      // Keep the in-memory queue usable if the tab hits its storage quota.
      saved = false;
    }
  }
  return {
    open(verifiedSeat, remaining, doc) {
      expires = Date.now() + Math.min(maxAge, remaining);
      if (seat) {
        if (seat !== verifiedSeat) throw Error("Your room access has changed.");
        return;
      }
      seat = verifiedSeat;
      try {
        const entry = JSON.parse(storage.getItem(key));
        if (!entry) return;
        if (entry.seat !== seat || !seat || !(entry.expires > Date.now())) return clear();
        queued = Y.mergeUpdates(entry.updates.map(decode));
        Y.applyUpdate(doc, queued, this);
      } catch {
        clear();
        return "A saved edit could not be restored. Check the shared code.";
      }
    },
    extend(remaining) {
      expires = Date.now() + Math.min(maxAge, remaining);
      if (active || queued) checkpoint();
    },
    append(bytes) {
      queued = queued ? Y.mergeUpdates([queued, bytes]) : bytes;
      checkpoint();
    },
    next() {
      if (active) return active;
      active = queued;
      queued = null;
      return active;
    },
    acknowledge(bytes) {
      if (bytes !== active) return;
      active = null;
      checkpoint();
    },
    status() {
      return { unsent: !!(active || queued), saved };
    },
    clear,
  };
}

export function clearExpiredDrafts() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(prefix)) continue;
      try {
        if (!(JSON.parse(sessionStorage.getItem(key)).expires > Date.now()))
          sessionStorage.removeItem(key);
      } catch { sessionStorage.removeItem(key); }
    }
  } catch { /* Browser storage is unavailable. */ }
}
