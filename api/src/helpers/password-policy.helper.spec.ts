import { passwordProblem } from './password-policy.helper';

describe('passwordProblem', () => {
  it.each(['password', 'password1', 'Password123', 'P@ssw0rd2026', 'qwertyuiop', '1234567890'])(
    'refuses the common or short password %s',
    (password) => expect(passwordProblem(password)).not.toBeNull(),
  );

  it('counts bytes, because bcrypt ignores what comes after 72', () => {
    expect(passwordProblem('é'.repeat(36))).toBeNull();
    expect(passwordProblem('é'.repeat(37))).not.toBeNull();
  });

  it('refuses the name in the email address', () => {
    expect(passwordProblem('imena-sings-2026', 'imena@example.com')).not.toBeNull();
    expect(passwordProblem('imena-sings-2026', 'other@example.com')).toBeNull();
    // Too short to mean anything.
    expect(passwordProblem('violet kettle harbour', 'le@example.com')).toBeNull();
  });

  it('asks for no particular symbols', () => {
    expect(passwordProblem('violet kettle harbour')).toBeNull();
  });
});
