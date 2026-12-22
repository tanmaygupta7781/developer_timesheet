import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

/**
 * Scramble a plain-text password using Node's built-in scrypt + random salt.
 * Stored format: `<hex-salt>:<hex-derived-key>`.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

/**
 * Safely verify a plain-text password against a stored `<salt>:<hash>` string.
 * Uses constant-time comparison to resist timing attacks.
 */
export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const parts = stored.split(":");
  if (parts.length !== 2) return false;

  const [salt, savedHex] = parts;
  if (!salt || !savedHex) return false;

  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(savedHex, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
