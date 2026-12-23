import { QueryFailedError } from 'typeorm';
import { loggableError, withoutEmails } from './safe-log';

describe('what may be logged', () => {
  it('takes email addresses out', () => {
    expect(withoutEmails('No account for a.b+c@mail.example.com, <d@e.rw>')).toBe('No account for [email], <[email]>');
  });

  it('keeps a query but not its values or the row it names', () => {
    const driverError = Object.assign(new Error('duplicate key'), {
      code: '23505',
      constraint: 'UQ_1',
      detail: 'Key (phone)=(0780000000) already exists.',
    });
    const logged = JSON.stringify(loggableError(new QueryFailedError('INSERT INTO x VALUES ($1)', ['0780000000'], driverError)));
    expect(logged).toContain('INSERT INTO x');
    expect(logged).toContain('UQ_1');
    expect(logged).not.toContain('0780000000');
  });
});
