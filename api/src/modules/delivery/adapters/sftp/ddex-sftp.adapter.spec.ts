import { Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { mkdtemp, readdir, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { newPrivateKey, startSftpServer, TestSftpServer } from '../../../../../test/utils/sftp-server';
import { DeliveryType } from '../../../../constants/delivery.constants';
import { DdexPackageBuilder } from '../../packaging/ddex-package.builder';
import { LocalDiskPackageStorage } from '../../packaging/package-storage';
import { DeliveryBlockedError, DeliveryContext } from '../delivery-adapter.interface';
import { PartnerSecrets } from '../partner-secrets';
import { DdexSftpAdapter } from './ddex-sftp.adapter';

const UPC = '0731234567898';
const audio = Buffer.alloc(300_000, 'lens audio ');
const cover = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(5000, 1)]);
const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');

/** The adapter with the real package builder, against an SFTP server on this machine. */
// Real files over a real connection, which a busy machine does slowly.
jest.setTimeout(30_000);

describe('DDEX over SFTP', () => {
  const clientKey = newPrivateKey();
  let folder: string;
  let server: TestSftpServer;
  let env: Record<string, string>;
  let storage: LocalDiskPackageStorage;
  let adapter: DdexSftpAdapter;

  const config = { get: (name: string) => env[name] } as never;
  const remote = () => join(folder, 'remote');

  const context = (settings = {}, type = DeliveryType.INSERT) =>
    ({
      release: { id: 'r1' },
      deals: [],
      delivery: { id: 'd1', attempt: 1, type },
      partner: {
        name: 'North',
        slug: 'north',
        secretRef: 'PARTNER_NORTH_KEY',
        config: {
          host: 'localhost',
          port: server.port,
          username: 'lens',
          basePath: 'in/lens',
          hostKey: server.hostKey,
          ...settings,
        },
      },
      assets: {
        audioUrl: () => 'https://res.cloudinary.com/lens/video/authenticated/a.wav',
        coverUrl: () => 'https://res.cloudinary.com/lens/image/upload/c.jpg',
      },
    }) as unknown as DeliveryContext;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'lens-sftp-'));
    await (await import('fs/promises')).mkdir(remote());
    server = await startSftpServer(remote(), clientKey);
    env = {
      PARTNER_NORTH_KEY: clientKey,
      PARTNER_HOSTS: 'localhost',
      CLOUDINARY_CLOUD_NAME: 'lens',
      DELIVERY_PACKAGE_DIR: join(folder, 'kept'),
    };
    for (const level of ['log', 'warn', 'error'] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined);
    }
    jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      return new Response(String(url).endsWith('.wav') ? audio : cover);
    });
    const generator = {
      loadReleaseData: async () => ({
        release: { upc: UPC, coverArtChecksumSha256: sha256(cover) },
        tracks: [
          { id: 't1', title: 'One', audioFiles: [{ fileType: 'WAV', checksumSha256: sha256(audio) }] },
        ],
      }),
      blockers: () => [],
      build: async () => ({ xml: '<ern/>' }),
    } as never;
    storage = new LocalDiskPackageStorage(config);
    const secrets = new PartnerSecrets(config);
    // The server is on this machine, which a real partner may never be.
    jest.spyOn(secrets, 'hostPolicy').mockImplementation(() => ({
      hosts: (env.PARTNER_HOSTS ?? '').split(','),
      allowPrivate: env.PRIVATE !== 'no',
    }));
    adapter = new DdexSftpAdapter(generator, new DdexPackageBuilder(generator, config, storage), secrets);
  });
  afterEach(async () => {
    await server.close();
    jest.restoreAllMocks();
    await rm(folder, { recursive: true, force: true });
  });

  it('uploads the files, then the message, then the manifest, each under its final name last', async () => {
    const receipt = await adapter.deliver(context());
    const root = `in/lens/${receipt.batchId}`;
    expect(server.named).toEqual([
      `${root}/${UPC}/resources/${UPC}_01_001.wav`,
      `${root}/${UPC}/resources/${UPC}.jpg`,
      `${root}/${UPC}/${UPC}.xml`,
      `${root}/BatchComplete_${receipt.batchId}.xml`,
    ]);
    expect(readFileSync(join(remote(), server.named[0]))).toEqual(audio);
    expect(readFileSync(join(remote(), server.named[1]))).toEqual(cover);
    expect((await readdir(remote(), { recursive: true })).filter((name) => /part$/.test(name))).toEqual([]);
    expect(receipt).toMatchObject({ sent: true, messageId: 'LENS-d1-1' });
    expect(await storage.open(receipt.packageKey!)).not.toBeNull();
  });

  it('sends a takedown as a message without files', async () => {
    const { batchId } = await adapter.takedown(context({}, DeliveryType.TAKEDOWN));
    expect(server.named).toEqual([
      `in/lens/${batchId}/${UPC}/${UPC}.xml`,
      `in/lens/${batchId}/BatchComplete_${batchId}.xml`,
    ]);
  });

  it('refuses a server whose key changed, before showing it who Lens is', async () => {
    const other = 'SHA256:' + 'A'.repeat(43);
    const error = await adapter.deliver(context({ hostKey: other })).catch((reason) => reason);
    expect(error).toBeInstanceOf(DeliveryBlockedError);
    expect(error.details[0]).toContain(server.hostKey);
    expect(server.connections).toBe(0);
  });

  it('says so when the server refuses the key, or the key cannot be read', async () => {
    env.PARTNER_NORTH_KEY = newPrivateKey();
    await expect(adapter.deliver(context())).rejects.toMatchObject({
      details: ['The server refused the user name or key'],
    });
    env.PARTNER_NORTH_KEY = 'not a key';
    const error = await adapter.deliver(context()).catch((reason) => reason);
    expect(error).toBeInstanceOf(DeliveryBlockedError);
    expect(JSON.stringify([error.message, error.details])).not.toContain('not a key');
  });

  it('reads a key kept on one line', async () => {
    env.PARTNER_NORTH_KEY = clientKey.replace(/\n/g, '\\n');
    expect((await adapter.deliver(context())).sent).toBe(true);
  });

  it('fails, to be tried again, when the connection drops or bytes go missing', async () => {
    server.onWrite = (connection) => connection.end();
    const dropped = await adapter.deliver(context()).catch((reason) => reason);
    expect(dropped).toBeInstanceOf(Error);
    expect(dropped).not.toBeInstanceOf(DeliveryBlockedError);

    server.onWrite = undefined;
    server.loseBytes = true;
    await expect(adapter.deliver(context())).rejects.toThrow('incomplete (0 of 300000 bytes)');
    // Nothing got its final name, so the partner sees no batch; and no copy is kept.
    expect(server.named).toEqual([]);
    expect(existsSync(env.DELIVERY_PACKAGE_DIR)).toBe(false);

    server.loseBytes = false;
    expect((await adapter.deliver(context())).sent).toBe(true);
  });

  it('counts a batch as sent when only our own copy could not be kept', async () => {
    jest.spyOn(storage, 'save').mockRejectedValue(new Error('disk full'));
    expect(await adapter.deliver(context())).toMatchObject({ sent: true, packageKey: undefined });
  });

  it('names what is missing in the setup and never contacts another host', async () => {
    expect(await adapter.validate(context())).toEqual([]);
    delete env.PARTNER_NORTH_KEY;
    const issues = await adapter.validate(context({ host: 'other.example', username: '', hostKey: '' }));
    expect(issues.map(({ message }) => message)).toEqual([
      '"other.example" is not in PARTNER_HOSTS',
      'The partner has no user name',
      expect.stringContaining('no server key'),
      expect.stringContaining('credential variable'),
    ]);
    env.PARTNER_NORTH_KEY = clientKey;
    env.PRIVATE = 'no';
    await expect(adapter.deliver(context())).rejects.toMatchObject({
      details: ['The partner host resolves to a private address'],
    });
    expect(server.connections).toBe(0);
  });
});
