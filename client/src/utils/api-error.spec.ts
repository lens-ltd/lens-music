import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from './api-error';
import { getApiErrorMessage } from './errors.helper';

describe.each([apiErrorMessage, getApiErrorMessage])('%o', (read) => {
  it('shows what the API says, unless the API did not expect the error', () => {
    expect(read({ status: 409, data: { message: 'Already in use' } }, 'Could not save')).toBe('Already in use');
    const unexpected = { status: 500, data: { message: 'Something went wrong', errorCode: 'UNEXPECTED', requestId: 'a1b2c3d4e5f6' } };
    expect(read(unexpected, 'Could not save')).toBe('Could not save (a1b2c3d4e5f6)');
  });
});
