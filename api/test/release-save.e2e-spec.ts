import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

describe('Saving a release (e2e)', () => {
  let app: INestApplication;
  let owner: Awaited<ReturnType<typeof registerUser>>;
  let id: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(app.get(DataSource));
    owner = await registerUser(app, 'save-owner@example.com');
    id = (await http().post('/api/releases').set(bearer(owner.token)).send({}).expect(201)).body.data.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('returns a checked release to draft when it is edited', async () => {
    await app.get(DataSource).query(`UPDATE "releases" SET "status" = 'VALIDATED' WHERE "id" = $1`, [id]);
    await http().patch(`/api/releases/${id}`).set(bearer(owner.token)).send({ title: 'Umuseke' }).expect(200);
    const saved = await http().get(`/api/releases/${id}`).set(bearer(owner.token)).expect(200);
    expect(saved.body.data).toMatchObject({ status: 'DRAFT', title: 'Umuseke' });
  });

  it.each([
    ['patch', 'overview'], ['patch', 'territories'], ['get', 'genres'], ['post', 'genres'], ['delete', 'genres'],
  ] as const)('no longer answers the previous wizard: %s %s', async (method, path) => {
    await http()[method](`/api/releases/${id}/${path}`).set(bearer(owner.token)).expect(404);
  });
});
