import assert from "node:assert/strict";
import test from "node:test";
import { roomClock } from "../src/roomClock.js";

test("the room clock counts overlapping outages once and rejects replayed credit", () => {
  let now = 0;
  const clock = roomClock(() => now);
  clock.disconnected();
  now += 15000;
  clock.connected();
  assert.equal(clock.snapshot().available, 0);
  clock.disconnected();
  now += 21000;
  clock.disconnected();
  now += 24000;
  assert.equal(clock.grant(45000), false);
  clock.connected();
  assert.equal(clock.snapshot().available, 45000);
  assert.equal(clock.grant(46000), false);
  assert.equal(clock.grant(45000), true);
  assert.equal(clock.grant(45000), false);
  assert.deepEqual(clock.snapshot(), { remaining: 7185000, credited: 45000, available: 0 });
  clock.disconnected();
  now += 1900000;
  clock.connected();
  assert.equal(clock.snapshot().available, 1755000);
  assert.equal(clock.grant(1800000), true);
  assert.equal(clock.snapshot().remaining, 9000000 - now);
});

test("no time can be added after expiration", () => {
  let now = 0;
  const clock = roomClock(() => now);
  clock.connected();
  clock.disconnected();
  now += 11000;
  clock.connected();
  now = 7200000;
  assert.equal(clock.grant(11000), false);
  assert.equal(clock.snapshot().remaining, 0);
});
