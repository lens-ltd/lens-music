import bcrypt from 'bcrypt';

/** How much work one guess costs. Each step doubles it. */
const COST = process.env.NODE_ENV === 'test' ? 10 : 12;

export const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, COST);

export const comparePasswords = (password: string, hash: string): Promise<boolean> => bcrypt.compare(password, hash);

/** Made when a guess cost less than it does now. */
export const isWeakHash = (hash: string): boolean => bcrypt.getRounds(hash) < COST;

/**
 * Compares, and takes as long for a hash made at a lower cost as for one made
 * today, so the time does not say that the account is there.
 */
export const comparePasswordsEvenly = async (password: string, hash: string): Promise<boolean> => {
  const matches = await bcrypt.compare(password, hash);
  for (let extra = 2 ** Math.max(COST - bcrypt.getRounds(hash), 0) - 1; extra > 0; extra -= 1) {
    await bcrypt.compare(password, hash);
  }
  return matches;
};
