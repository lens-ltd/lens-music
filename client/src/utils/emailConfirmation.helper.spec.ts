import { describe, expect, it } from 'vitest';
import {
  emailLinkFailure,
  isEmailUnverifiedError,
  needsEmailConfirmation,
} from './emailConfirmation.helper';

describe('needsEmailConfirmation', () => {
  it('is true only when the API said the address is not confirmed', () => {
    expect(needsEmailConfirmation({ emailVerified: false })).toBe(true);
    expect(needsEmailConfirmation({ emailVerified: true })).toBe(false);
  });

  it('treats a session with no answer yet as confirmed', () => {
    expect(needsEmailConfirmation({})).toBe(false);
    expect(needsEmailConfirmation(undefined)).toBe(false);
  });
});

describe('emailLinkFailure', () => {
  it('reads 400 as expired and anything else as not valid', () => {
    expect(emailLinkFailure({ status: 400, data: {} })).toBe('expired');
    expect(emailLinkFailure({ status: 404, data: {} })).toBe('invalid');
    expect(emailLinkFailure({ status: 'FETCH_ERROR' })).toBe('invalid');
    expect(emailLinkFailure(undefined)).toBe('invalid');
  });
});

describe('isEmailUnverifiedError', () => {
  it('matches the refusal code only', () => {
    expect(isEmailUnverifiedError({ status: 403, data: { code: 'email.unverified' } })).toBe(true);
    expect(isEmailUnverifiedError({ status: 403, data: { message: 'Forbidden' } })).toBe(false);
    expect(isEmailUnverifiedError(new Error('nope'))).toBe(false);
  });
});
