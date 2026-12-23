import { describe, expect, it } from 'vitest';
import { isHttpUrl } from '@/utils/webAddress.helper';
import { cleanLinks, heldByMe, heldByOther } from './verification.helpers';

describe('verification helpers', () => {
  it('drops blank and repeated links', () => {
    expect(cleanLinks([' https://a.example/x ', '', 'https://a.example/x', 'https://b.example'])).toEqual([
      'https://a.example/x',
      'https://b.example',
    ]);
  });

  it('accepts only web addresses', () => {
    expect(isHttpUrl('https://open.spotify.com/artist/1')).toBe(true);
    expect(isHttpUrl('spotify.com/artist/1')).toBe(false);
    expect(isHttpUrl('ftp://files.example/a')).toBe(false);
    expect(isHttpUrl('https://localhost')).toBe(false);
  });

  it('treats a claim as held only while it is fresh', () => {
    const now = Date.parse('2026-12-23T12:00:00Z');
    const claim = { claimedBy: { id: 'u1', name: 'A' }, claimedAt: '2026-12-23T11:30:00Z' };
    expect(heldByOther(claim, 'u2', 60, now)).toBe(true);
    expect(heldByOther(claim, 'u1', 60, now)).toBe(false);
    expect(heldByMe(claim, 'u1', 60, now)).toBe(true);
    expect(heldByOther(claim, 'u2', 20, now)).toBe(false);
    expect(heldByOther({ claimedBy: null, claimedAt: null }, 'u2', 60, now)).toBe(false);
  });
});
