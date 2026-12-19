const lifetime = 2 * 60 * 60 * 1000;
const limit = 30 * 60 * 1000;

// Measure the union of interruptions, even if both sockets disappear.
// Only the server clock contributes to an extension.
export function roomClock(now = Date.now) {
  const initialEnd = now() + lifetime;
  let paired = false, interruptedAt = null, lost = 0, credited = 0;
  function snapshot() {
    return {
      remaining: Math.max(0, initialEnd + credited - now()),
      available: Math.floor(lost / 1000) * 1000 - credited,
      credited,
    };
  }
  return {
    snapshot,
    disconnected() {
      if (paired && interruptedAt === null) interruptedAt = now();
    },
    connected() {
      paired = true;
      if (interruptedAt === null) return;
      lost = Math.min(limit, lost + Math.max(0, now() - interruptedAt));
      interruptedAt = null;
    },
    grant(expectedTotal) {
      const state = snapshot();
      if (!paired || interruptedAt !== null || !state.remaining || !state.available ||
          expectedTotal !== credited + state.available) return false;
      credited = expectedTotal;
      return true;
    },
  };
}
