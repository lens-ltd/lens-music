import { describe, expect, it } from 'vitest';
import { completeWebAddress, isHttpUrl, isProfileLink } from './webAddress.helper';

describe('web addresses', () => {
  it('completes an address typed without its beginning, and leaves the rest', () => {
    expect(completeWebAddress(' instagram.com/name ')).toBe('https://instagram.com/name');
    expect(completeWebAddress('www.name.co.rw')).toBe('https://www.name.co.rw');
    for (const value of ['https://a.example/x', 'first.last', '4738512', '@name', 'javascript:alert(1)']) {
      expect(completeWebAddress(value)).toBe(value);
    }
  });

  it('knows what may be shown as a link', () => {
    expect(isHttpUrl('https://a.example/x')).toBe(true);
    for (const value of ['javascript:alert(1)', 'data:text/html,x', '/dashboard', '4738512', '']) {
      expect(isHttpUrl(value)).toBe(false);
    }
  });

  it('takes an artist id or handle in a profile field, and no other scheme', () => {
    for (const value of ['https://a.example/x', '4738512', '@first.last', 'spotify:artist:3WrFJ7']) {
      expect(isProfileLink(value)).toBe(true);
    }
    for (const value of ['javascript:alert(1)', 'javascript:x', 'not a link']) expect(isProfileLink(value)).toBe(false);
  });
});
