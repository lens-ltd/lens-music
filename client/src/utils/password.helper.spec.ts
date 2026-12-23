import { describe, expect, it } from 'vitest';
import { passwordProblem, passwordRefusal } from './password.helper';

describe('passwordProblem', () => {
  it('checks length in bytes and the email name', () => {
    expect(passwordProblem('password1')).toBe('short');
    expect(passwordProblem('é'.repeat(37))).toBe('long');
    expect(passwordProblem('imena-sings-2026', 'imena@example.com')).toBe('email');
    expect(passwordProblem('violet kettle harbour', 'imena@example.com')).toBeNull();
  });
});

describe('passwordRefusal', () => {
  it('knows the reasons the API gives, and nothing else', () => {
    const t = (key: string) => key;
    expect(passwordRefusal({ data: { errorCode: 'password.common' } }, t)).toBe('auth.passwordProblem.common');
    expect(passwordRefusal({ data: { errorCode: 'NOT_FOUND' } }, t)).toBeNull();
    expect(passwordRefusal(undefined, t)).toBeNull();
  });
});
