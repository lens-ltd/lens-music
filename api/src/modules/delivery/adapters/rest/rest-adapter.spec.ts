import { Logger } from '@nestjs/common';
import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import { AddressInfo } from 'net';
import { DeliveryPartner } from '../../../../entities/delivery-partner.entity';
import { DeliveryBlockedError, DeliveryContext, DeliveryReceipt } from '../delivery-adapter.interface';
import { hostProblem, isPublicAddress, parsePartnerHosts, publicLookup } from '../partner-hosts';
import { PartnerSecrets } from '../partner-secrets';
import { PartnerHostError, PartnerHttpClient, PartnerHttpError } from './partner-http.client';
import { RestAdapterBase } from './rest-adapter.base';

const TOKEN = 'token-that-must-stay-secret';

interface Seen {
  method?: string;
  url?: string;
  headers: IncomingMessage['headers'];
  body: string;
}

/** A partner made up for these tests, on this machine. */
describe('partner API base', () => {
  let server: Server;
  let baseUrl: string;
  let seen: Seen[];
  let waits: number[];
  let answers: Array<(response: ServerResponse) => void>;
  let logged: string[];

  const json = (status: number, body: unknown, headers = {}) => (response: ServerResponse) => {
    response.writeHead(status, { 'content-type': 'application/json', ...headers });
    response.end(JSON.stringify(body));
  };
  const drop = (response: ServerResponse) => response.destroy();

  beforeAll(async () => {
    server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        const { method, url, headers } = request;
        seen.push({ method, url, headers, body: Buffer.concat(chunks).toString() });
        (answers.shift() ?? json(200, { ok: true }))(response);
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    baseUrl = `http://localhost:${(server.address() as AddressInfo).port}/v1`;
  });
  afterAll(() => new Promise((done) => server.close(done)));

  beforeEach(() => {
    [seen, waits, answers, logged] = [[], [], [], []];
    for (const level of ['log', 'warn', 'error'] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation((...args: unknown[]) => void logged.push(String(args[0])));
    }
  });
  afterEach(() => jest.restoreAllMocks());

  const options = (extra = {}) => ({
    partner: 'mock',
    baseUrl,
    policy: { hosts: ['localhost'], allowPrivate: true },
    token: TOKEN,
    sleep: async (ms: number) => void waits.push(ms),
    ...extra,
  });
  const client = (extra = {}) => new PartnerHttpClient(options(extra));

  it('sends JSON with the token and the idempotency key', async () => {
    const answer = await client().request({
      method: 'POST',
      path: '/releases',
      body: { title: 'Été' },
      idempotencyKey: 'key-1',
    });
    expect(answer).toEqual({ status: 200, data: { ok: true } });
    expect(seen).toEqual([
      expect.objectContaining({ method: 'POST', url: '/v1/releases', body: '{"title":"Été"}' }),
    ]);
    expect(seen[0].headers).toMatchObject({
      authorization: `Bearer ${TOKEN}`,
      'idempotency-key': 'key-1',
    });
  });

  it('tries again when a repeat is harmless, with the same key', async () => {
    answers = [json(503, {}), drop];
    await client().request({ method: 'POST', path: 'a', body: {}, idempotencyKey: 'key-2' });
    expect(seen.map(({ headers }) => headers['idempotency-key'])).toEqual(['key-2', 'key-2', 'key-2']);
    expect(waits).toHaveLength(2);

    seen = [];
    answers = [json(500, {})];
    await client().request({ method: 'GET', path: 'a' });
    expect(seen).toHaveLength(2);
  });

  it('never repeats a write the partner may already have done', async () => {
    for (const answer of [json(500, {}), drop]) {
      seen = [];
      answers = [answer];
      await expect(client().request({ method: 'POST', path: 'a', body: {} })).rejects.toThrow(
        PartnerHttpError,
      );
      expect(seen).toHaveLength(1);
    }
  });

  it('waits as long as the partner asks, up to a minute, then gives up', async () => {
    answers = [json(429, {}, { 'retry-after': '7' }), json(429, {}, { 'retry-after': '9999' }), json(429, {})];
    await expect(client().request({ method: 'POST', path: 'a', body: {} })).rejects.toMatchObject({
      status: 429,
    });
    expect(waits).toEqual([7000, 60_000]);
    expect(seen).toHaveLength(3);
  });

  it('does not repeat a refused request', async () => {
    answers = [json(422, { errors: ['No UPC'] })];
    await expect(client().request({ method: 'GET', path: 'a' })).rejects.toMatchObject({
      status: 422,
      body: { errors: ['No UPC'] },
      isPermanent: true,
    });
    expect(seen).toHaveLength(1);
  });

  it('stops waiting for an answer that does not come', async () => {
    answers = [() => undefined];
    await expect(
      client({ timeoutMs: 100, attempts: 1 }).request({ method: 'GET', path: 'a' }),
    ).rejects.toThrow('did not answer within 0.1 s');
  });

  it('follows no redirect and stays under the partner address', async () => {
    answers = [json(302, {}, { location: 'http://169.254.169.254/' })];
    await expect(client().request({ method: 'GET', path: 'a' })).rejects.toMatchObject({ status: 302 });
    expect(seen).toHaveLength(1);
    for (const path of ['../admin', 'x/../../admin', 'http://other.example/']) {
      await expect(client().request({ method: 'GET', path })).rejects.toThrow(PartnerHostError);
    }
    expect(seen).toHaveLength(1);
  });

  it('logs the call without its token, query or body', async () => {
    answers = [json(400, { echo: TOKEN })];
    const call = client().request({
      method: 'POST',
      path: `artists/${TOKEN}?email=a@b.example`,
      body: { name: 'Private Person' },
    });
    const error = await call.catch((reason: Error) => reason);
    const text = logged.join('\n') + String(error);
    expect(text).toContain('mock POST /v1/artists/[token] 400');
    for (const secret of [TOKEN, 'a@b.example', 'Private Person']) expect(text).not.toContain(secret);
  });

  describe('hosts', () => {
    const policy = { hosts: parsePartnerHosts(' API.partner.example, localhost,10.0.0.1 ') };

    it.each([
      ['https://other.example', 'not in PARTNER_HOSTS'],
      ['https://api.partner.example.evil.example', 'not in PARTNER_HOSTS'],
      ['http://api.partner.example', 'HTTPS'],
      ['https://user:pass@api.partner.example', 'credential'],
      ['https://10.0.0.1', 'not by address'],
      ['', 'no valid address'],
    ])('refuses %s', (address, reason) => {
      expect(() => client({ baseUrl: address, policy })).toThrow(reason);
    });

    it('refuses an allowed name that points inside', async () => {
      expect(hostProblem('localhost', policy)).toBeNull();
      await expect(
        client({ baseUrl: 'https://localhost', policy }).request({ method: 'GET', path: 'a' }),
      ).rejects.toThrow('private address');
      await new Promise<void>((done) =>
        publicLookup(policy)('localhost', {}, (error) => {
          expect(error?.name).toBe('PrivateAddressError');
          done();
        }),
      );
    });

    it('knows public addresses from the others', () => {
      for (const address of ['8.8.8.8', '2a00:1450:4001:81b::200e']) {
        expect(isPublicAddress(address)).toBe(true);
      }
      for (const address of [
        '127.0.0.1', '10.1.2.3', '172.31.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1',
        '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fe80::1', 'fd00::1',
        '::ffff:10.0.0.1', '64:ff9b::a00:1', '2002:a00:1::', '2001:db8::1', 'localhost',
      ]) {
        expect([address, isPublicAddress(address)]).toEqual([address, false]);
      }
    });
  });

  describe('adapter', () => {
    class MockAdapter extends RestAdapterBase {
      readonly slug = 'mock';
      async deliver(ctx: DeliveryContext): Promise<DeliveryReceipt> {
        const partner = ctx.partner;
        try {
          const { data } = await this.client(partner, options()).request<{ id: string }>({
            method: 'POST',
            path: 'releases',
            body: {},
            idempotencyKey: this.idempotencyKey(ctx, 'release'),
          });
          return { sent: true, partnerReleaseId: data.id };
        } catch (error) {
          throw this.asDeliveryError(error, partner);
        }
      }
      update = this.deliver;
      takedown = this.deliver;
      pollStatus = async () => [];
    }
    const secrets = (env: Record<string, string>) =>
      new PartnerSecrets({ get: (name: string) => env[name] } as never);
    const partner = (extra = {}) =>
      ({
        name: 'Mock',
        slug: 'mock',
        secretRef: 'PARTNER_MOCK_KEY',
        config: { baseUrl: 'https://api.partner.example' },
        ...extra,
      }) as DeliveryPartner;
    const context = (extra = {}) =>
      ({ partner: partner(extra), delivery: { id: 'd1', attempt: 2 } }) as DeliveryContext;
    const env = { PARTNER_MOCK_KEY: TOKEN, PARTNER_HOSTS: 'api.partner.example', JWT_SECRET: 'x' };

    it('says what is missing in the setup', async () => {
      const adapter = new MockAdapter(secrets(env));
      expect(await adapter.validate(context())).toEqual([]);
      for (const [extra, reason] of [
        [{ secretRef: undefined }, 'names no credential'],
        [{ secretRef: 'PARTNER_OTHER' }, 'PARTNER_OTHER is empty'],
        // However the row was written, only partner variables are read.
        [{ secretRef: 'JWT_SECRET' }, 'JWT_SECRET is empty'],
        [{ config: { baseUrl: 'https://169.254.169.254' } }, 'not in PARTNER_HOSTS'],
      ] as const) {
        expect(await adapter.validate(context(extra))).toEqual([
          { code: 'partner.setup', message: expect.stringContaining(reason) },
        ]);
      }
    });

    it('uses one key per delivery and attempt, and separates a refusal from a failure', async () => {
      const adapter = new MockAdapter(secrets(env));
      answers = [json(503, {}), json(201, { id: 'r-9' })];
      expect(await adapter.deliver(context())).toEqual({ sent: true, partnerReleaseId: 'r-9' });
      expect(new Set(seen.map(({ headers }) => headers['idempotency-key']))).toEqual(
        new Set(['lens-d1-2-release']),
      );

      answers = [json(422, {})];
      await expect(adapter.deliver(context())).rejects.toThrow(DeliveryBlockedError);
      answers = [json(500, {}), json(500, {}), json(500, {})];
      await expect(adapter.deliver(context())).rejects.toThrow(PartnerHttpError);
    });
  });
});
