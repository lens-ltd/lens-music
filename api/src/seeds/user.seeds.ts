import { DataSource } from 'typeorm';
import { User } from '../entities/user.entity';
import logger from '../utils/logger';
import { hashPassword } from '../helpers/encryptions.helper';
import { UserStatus } from '../constants/user.constants';
import { adminEmail } from '../config/admin.config';
import { passwordProblem } from '../helpers/password-policy.helper';

const ADMIN_NAME = 'Lens Super Admin';

/**
 * Creates the first admin from `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD`. The
 * password only opens the account: the admin has to choose another one before
 * doing anything else. An admin that already exists is left alone.
 */
export const seedUsers = async (dataSource: DataSource) => {
  const repo = dataSource.getRepository(User);
  const email = adminEmail();
  const seedLog = logger.child({ seed: 'users' });

  const existingAdmin = await repo.findOne({ where: { email } });
  if (existingAdmin) {
    seedLog.debug({ email }, 'Skipped admin user (already exists)');
    return existingAdmin;
  }

  const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;
  if (!initialPassword) {
    throw new Error('Set ADMIN_INITIAL_PASSWORD to create the first admin');
  }
  const problem = passwordProblem(initialPassword, email);
  if (problem) throw new Error(`ADMIN_INITIAL_PASSWORD cannot be used: ${problem.message}`);

  const hashedPassword = await hashPassword(initialPassword);
  const adminUser = repo.create({
    email,
    password: hashedPassword,
    emailVerifiedAt: new Date(),
    name: ADMIN_NAME,
    status: UserStatus.ACTIVE,
    mustChangePassword: true,
  });

  const createdAdmin = await repo.save(adminUser);
  seedLog.info({ email, id: createdAdmin.id }, 'Admin user added');
  return createdAdmin;
};
