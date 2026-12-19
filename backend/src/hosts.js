import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Name + private code identifies a host without a database. The public ID alone
// has no authority. Always verify the full code before accepting an ID.
export function hostCodes(key) {
  if (typeof key !== "string" || key.length < 32)
    throw Error("Set HOST_CODE_SECRET to at least 32 random characters.");
  const sign = (id, name) => createHmac("sha256", key)
    .update("talent-iq/host/v1\0" + id + "\0" + name).digest("base64url");
  function normalize(input) {
    const name = typeof input === "string" ? input.normalize("NFC").trim().replace(/\s+/gu, " ") : "";
    if (/^(owner|admin|talent iq)$/i.test(name)) return null;
    return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’-]{0,47}$/u.test(name) ? name : null;
  }
  return {
    create(input) {
      const name = normalize(input);
      if (!name) return null;
      const id = randomBytes(16).toString("base64url");
      return { account: { id, name }, code: "TIQ-" + id + "." + sign(id, name) };
    },
    verify(input, code) {
      const name = normalize(input);
      if (!name || typeof code !== "string") return null;
      const match = /^TIQ-([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(code.trim());
      if (!match || !timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(match[1], name))))
        return null;
      return { id: match[1], name };
    },
  };
}
