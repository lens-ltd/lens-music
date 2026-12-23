import { createHmac, timingSafeEqual } from 'crypto';

export const AUDIO_LINK_MINUTES = 10;

const sign = (body: string): Buffer => {
  // Its own key, so a link can never pass for a session or the other way round.
  const key = createHmac('sha256', process.env.JWT_SECRET as string).update('audio-link').digest();
  return createHmac('sha256', key).update(body).digest();
};

/** A link to listen to one file. An audio player cannot send a session, so the link itself is the key. */
export function createAudioLink(audioFileId: string, now = Date.now()): { path: string; expiresAt: string } {
  const expires = Math.floor(now / 1000) + AUDIO_LINK_MINUTES * 60;
  const body = `${audioFileId}.${expires}`;
  return {
    path: `/audio?token=${body}.${sign(body).toString('base64url')}`,
    expiresAt: new Date(expires * 1000).toISOString(),
  };
}

/** The file a link is for, or null when it has expired or was not made here. */
export function readAudioLink(token: unknown, now = Date.now()): string | null {
  const match = typeof token === 'string' ? /^([0-9a-f-]{36})\.(\d{1,12})\.([\w-]{43})$/.exec(token) : null;
  if (!match) return null;
  const [, audioFileId, expires, signature] = match;
  const given = Buffer.from(signature, 'base64url');
  const expected = sign(`${audioFileId}.${expires}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return Number(expires) * 1000 > now ? audioFileId : null;
}
