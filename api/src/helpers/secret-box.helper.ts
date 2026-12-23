import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'crypto';

const VERSION = 'v1';

/** `MFA_ENCRYPTION_KEY`: 32 random bytes, in base64. */
export const readEncryptionKey = (value = process.env.MFA_ENCRYPTION_KEY): Buffer | null => {
  const key = Buffer.from(value ?? '', 'base64');
  return key.length === 32 ? key : null;
};

const requireKey = (): Buffer => {
  const key = readEncryptionKey();
  if (!key) throw new Error('MFA_ENCRYPTION_KEY is not set');
  return key;
};

/**
 * Locks bytes away for the database (AES-256-GCM). `owner` is bound to them,
 * so a value copied to another person's row does not open.
 */
export const seal = (plain: Buffer, owner: string): string => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', requireKey(), iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return [VERSION, ...[iv, cipher.getAuthTag(), body].map((part) => part.toString('base64'))].join('.');
};

export const open = (sealed: string, owner: string): Buffer => {
  const [version, ...parts] = sealed.split('.');
  if (version !== VERSION || parts.length !== 3) throw new Error('Unknown format of a sealed value');
  const [iv, tag, body] = parts.map((part) => Buffer.from(part, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', requireKey(), iv, { authTagLength: 16 })
    .setAAD(Buffer.from(owner))
    .setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]);
};

/** A hash that cannot be guessed at without the key, for codes short enough to type. */
export const keyedHash = (text: string): string =>
  createHmac('sha256', requireKey()).update(`recovery-code:${text}`).digest('hex');
