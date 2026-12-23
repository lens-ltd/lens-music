import { open, readEncryptionKey, seal } from './secret-box.helper';

describe('sealed values', () => {
  const before = process.env.MFA_ENCRYPTION_KEY;
  beforeAll(() => {
    process.env.MFA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  });
  afterAll(() => {
    if (before === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = before;
  });

  it('opens for its owner only, and only unchanged', () => {
    const sealed = seal(Buffer.from('secret'), 'one');
    expect(sealed).not.toContain(Buffer.from('secret').toString('base64'));
    expect(open(sealed, 'one').toString()).toBe('secret');
    expect(seal(Buffer.from('secret'), 'one')).not.toBe(sealed);
    expect(() => open(sealed, 'two')).toThrow();
    const [version, iv, tag, body] = sealed.split('.');
    const changed = Buffer.from(body, 'base64');
    changed[0] ^= 1;
    expect(() => open([version, iv, tag, changed.toString('base64')].join('.'), 'one')).toThrow();
  });

  it('needs a key of 32 bytes', () => {
    expect(readEncryptionKey('')).toBeNull();
    expect(readEncryptionKey(Buffer.alloc(16).toString('base64'))).toBeNull();
    expect(readEncryptionKey(Buffer.alloc(32).toString('base64'))).toHaveLength(32);
  });
});
