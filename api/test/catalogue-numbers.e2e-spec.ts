import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { Release } from '../src/entities/release.entity';
import { IdentifiersService } from '../src/modules/identifiers/identifiers.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

/** A label numbers its own releases (ID-3). */
describe('Catalogue numbers (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let token: string;
  let label: string;

  const call = (method: 'post' | 'patch', path: string, body: object) =>
    request(app.getHttpServer())[method](`/api${path}`).set(bearer(token)).send(body);
  const newRelease = async (labelId?: string): Promise<string> => {
    const { id } = (await call('post', '/releases', {}).expect(201)).body.data;
    await dataSource.query(`DELETE FROM release_labels WHERE release_id = $1`, [id]);
    if (labelId) await dataSource.query(`INSERT INTO release_labels (release_id, label_id, type) VALUES ($1, $2, 'PRIMARY')`, [id, labelId]);
    await dataSource.query(`UPDATE releases SET digital_release_date = '2027-02-01' WHERE id = $1`, [id]);
    return id;
  };
  /** What submitting does, without the rest of a complete release. */
  const assign = (id: string) =>
    dataSource.transaction(async (manager) => {
      const release = await manager.getRepository(Release).findOneByOrFail({ id: id as never });
      await app.get(IdentifiersService).assignCatalogNumber(release, manager);
      return (await manager.getRepository(Release).findOneByOrFail({ id: id as never })).catalogNumber;
    });

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    token = (await registerUser(app, 'catalogue-label@example.com')).token;
    label = (await call('post', '/labels', { name: 'Kigali Sounds', catalogPattern: 'kgl-yyyy-###', catalogNextNumber: 12 }).expect(201)).body.data.id;
  });
  afterAll(() => app?.close());

  it('takes only a pattern it can number with', async () => {
    for (const catalogPattern of ['KGL', 'KGL-#', '##-##', 'KGL_###', 'K'.repeat(30) + '##']) {
      await call('patch', `/labels/${label}`, { catalogPattern }).expect(400);
    }
    await call('patch', `/labels/${label}`, { catalogNextNumber: 0 }).expect(400);
  });

  it('numbers releases in turn, by the year they come out', async () => {
    const [first, second] = [await newRelease(label), await newRelease(label)];
    const numbers = await Promise.all([assign(first), assign(second)]);
    expect(numbers.sort()).toEqual(['KGL-2027-012', 'KGL-2027-013']);
    // Submitting again keeps the number.
    expect(await assign(first)).toMatch(/^KGL-2027-01[23]$/);
    expect(await assign(await newRelease(label))).toBe('KGL-2027-014');
  });

  it('passes over a number that a release has already', async () => {
    const taken = await newRelease();
    await dataSource.query(`UPDATE releases SET catalog_number = 'KGL-2027-015' WHERE id = $1`, [taken]);
    expect(await assign(await newRelease(label))).toBe('KGL-2027-016');
  });

  it('keeps the Lens number without a pattern', async () => {
    expect(await assign(await newRelease())).toMatch(/^LNS\d{4,10}$/);
    await call('patch', `/labels/${label}`, { catalogPattern: '' }).expect(200);
    expect(await assign(await newRelease(label))).toMatch(/^LNS\d{4,10}$/);
  });
});
