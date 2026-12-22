import { randomBytes } from "node:crypto";

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

/** Short, URL-safe, unguessable id (base36, ~82 bits at the default length). */
export function newId(length = 16): string {
  // 252 is the largest multiple of 36 that fits in a byte; rejecting the rest
  // keeps every character equally likely.
  let out = "";
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < 252 && out.length < length) out += ALPHABET[byte % 36];
    }
  }
  return out;
}
