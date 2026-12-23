import { codeForStep, stepAt, stepOfCode, toBase32, totpAddress } from './totp.helper';

const KEY = Buffer.from('12345678901234567890');

describe('authenticator codes', () => {
  // The SHA-1 examples of RFC 6238, cut to six digits.
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [20000000000, '353130'],
  ])('at %s seconds the code is %s', (seconds, code) => {
    expect(codeForStep(KEY, stepAt(seconds * 1000))).toBe(code);
  });

  it('spells a key as the apps expect', () => {
    expect(toBase32(KEY)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(totpAddress(KEY, 'a@b.rw')).toBe(
      'otpauth://totp/Lens%20Music%3Aa%40b.rw?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Lens%20Music',
    );
  });

  it('takes a code one step early or late, and no further', () => {
    const at = 1234567890000;
    const now = stepAt(at);
    for (const away of [-1, 0, 1]) expect(stepOfCode(KEY, codeForStep(KEY, now + away), at)).toBe(now + away);
    for (const away of [-2, 2]) expect(stepOfCode(KEY, codeForStep(KEY, now + away), at)).toBeNull();
    expect(stepOfCode(KEY, '12345', at)).toBeNull();
  });
});
