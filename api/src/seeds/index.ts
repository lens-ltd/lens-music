import 'dotenv/config';
import 'reflect-metadata';
import { AppDataSource } from '../data-source';
import { migratesOnBoot, requireMigrated } from '../helpers/database.helper';
import logger from '../utils/logger';
import { seedPermissions } from './permission.seeds';
import { seedUsers } from './user.seeds';
import { seedRoles } from './role.seeds';
import { seedStaticReleaseNavigation } from './static-release-navigation.seeds';
import { seedStores } from './store.seeds';
import { seedGenres } from './genre.seeds';
import { seedDeliveryRoutes } from './delivery.seeds';

/** Users before roles so SUPER_ADMIN seed can attach permissions and assign the admin user. */
const seeds = [
  seedPermissions,
  seedUsers,
  seedRoles,
  seedStaticReleaseNavigation,
  seedStores,
  // After stores: every active store gets a route.
  seedDeliveryRoutes,
  seedGenres,
];

const runSeeds = async () => {
  logger.info('Connecting to database...');
  await AppDataSource.initialize();
  logger.info('Database connected.');
  // The schema comes from migrations (OPS-1), so a fresh database is seedable.
  if (migratesOnBoot()) await AppDataSource.runMigrations();
  await requireMigrated(AppDataSource);

  for (const seed of seeds) {
    logger.info(`Running seed: ${seed.name}`);
    await seed(AppDataSource);
  }

  await AppDataSource.destroy();
  logger.info('All seeds completed.');
};

runSeeds().catch((err) => {
  logger.error({ err }, 'Seed runner failed');
  process.exit(1);
});
