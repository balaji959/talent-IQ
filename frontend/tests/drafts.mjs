import { test } from "node:test";
import assert from "node:assert/strict";
import * as Y from "yjs";
import { roomDraft } from "../src/lib/roomDraft.js";

function tabStorage() {
  const items = new Map();
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: key => items.delete(key),
    count: () => items.size,
  };
}

test("refresh restores pending edits, including deletes, only for the matching seat", () => {
  const storage = tabStorage();
  const draft = roomDraft("test", "guest", storage);
  const local = new Y.Doc();
  const text = local.getText("code");
  text.insert(0, "original");
  const original = Y.encodeStateAsUpdate(local);
  draft.open("A", 60000, local);
  local.on("update", bytes => draft.append(bytes));
  text.insert(0, "prefix ");
  const first = draft.next();
  text.delete(7, 8);
  text.insert(7, "changed");
  assert.equal(storage.count(), 1);
  assert.equal(draft.next(), first);
  const doc = new Y.Doc();
  Y.applyUpdate(doc, original);
  roomDraft("different", "guest", storage).open("A", 60000, doc);
  roomDraft("test", "host", storage).open("A", 60000, doc);
  assert.equal(doc.getText("code").toString(), "original");
  const restored = roomDraft("test", "guest", storage);
  restored.open("A", 60000, doc);
  assert.equal(doc.getText("code").toString(), "prefix changed");
  draft.acknowledge(first);
  assert.equal(draft.status().unsent, true);
  const other = new Y.Doc();
  Y.applyUpdate(other, original);
  roomDraft("test", "guest", storage).open("B", 60000, other);
  assert.equal(other.getText("code").toString(), "original");
  assert.equal(storage.count(), 0);
});

test("data expires and storage limits leave an in-memory queue", () => {
  const storage = tabStorage();
  const draft = roomDraft("test", "host", storage);
  const doc = new Y.Doc();
  doc.getText("code").insert(0, "pending");
  draft.open("seat", 0, doc);
  draft.append(Y.encodeStateAsUpdate(doc));
  const restored = new Y.Doc();
  roomDraft("test", "host", storage).open("seat", 5000, restored);
  assert.equal(restored.getText("code").length, 0);
  assert.equal(storage.count(), 0);
  storage.setItem = () => { throw new Error("quota"); };
  draft.append(Y.encodeStateAsUpdate(doc));
  assert.deepEqual(draft.status(), { unsent: true, saved: false });
  draft.acknowledge(draft.next());
  assert.deepEqual(draft.status(), { unsent: false, saved: true });
});
