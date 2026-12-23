import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { seedDeliveryRoutes } from '../src/seeds/delivery.seeds';
import { seedGenres } from '../src/seeds/genre.seeds';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedStaticReleaseNavigation } from '../src/seeds/static-release-navigation.seeds';
import { seedStores } from '../src/seeds/store.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';

describe('Seeds (e2e)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app?.close();
  });

  it('run as the API login, and again without replacing what is there', async () => {
    const dataSource = app.get(DataSource);
    const steps = () => dataSource.query(`SELECT "id", "step_name" FROM "static_release_navigation" ORDER BY "step_name"`);
    // In the order of `npm run seed`.
    const seedAll = async () => {
      for (const seed of [seedPermissions, seedUsers, seedRoles, seedStaticReleaseNavigation, seedStores, seedDeliveryRoutes, seedGenres]) {
        await seed(dataSource);
      }
    };
    await seedAll();
    const first = await steps();
    expect(first.length).toBeGreaterThan(0);
    await seedAll();
    expect(await steps()).toEqual(first);
  });
});
