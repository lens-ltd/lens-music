import { createHmac, timingSafeEqual } from 'crypto';

/** Codes of authenticator apps (RFC 6238): six digits that change every 30 seconds. */
const STEP_SECONDS = 30;
const DIGITS = 6;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** The spelling authenticator apps take a key in. */
export const toBase32 = (bytes: Buffer): string => {
  const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join('');
  return (bits.match(/.{1,5}/g) ?? []).map((group) => ALPHABET[parseInt(group.padEnd(5, '0'), 2)]).join('');
};

export const stepAt = (at = Date.now()): number => Math.floor(at / 1000 / STEP_SECONDS);

export const codeForStep = (key: Buffer, step: number): string => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const number = (digest.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(number).padStart(DIGITS, '0');
};

/** The step a code belongs to, one either side of now for clocks that differ, or null. */
export const stepOfCode = (key: Buffer, code: string, at = Date.now()): number | null => {
  if (!/^\d{6}$/.test(code)) return null;
  const now = stepAt(at);
  return (
    [now, now - 1, now + 1].find((step) => timingSafeEqual(Buffer.from(codeForStep(key, step)), Buffer.from(code))) ?? null
  );
};

/** What the QR code holds. */
export const totpAddress = (key: Buffer, account: string): string => {
  const issuer = 'Lens Music';
  const query = new URLSearchParams({ secret: toBase32(key), issuer });
  // Some apps show a plus sign as it is.
  return `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?${query.toString().replace(/\+/g, '%20')}`;
};
