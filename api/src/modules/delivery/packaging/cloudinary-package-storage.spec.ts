import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { CloudinaryPackageStorage } from './cloudinary-package-storage';

const key = 'deliveries/d/1/20261223.zip';

describe('CloudinaryPackageStorage', () => {
  const storage = new CloudinaryPackageStorage({ getOrThrow: () => 'test' } as unknown as ConfigService);
  afterEach(() => jest.restoreAllMocks());

  it('stores a package privately, and passes on a failure', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'lens-test-'));
    const path = join(directory, 'a.zip');
    await writeFile(path, 'package');
    const upload = jest.spyOn(cloudinary.uploader, 'upload_large');
    upload.mockImplementation(((_path: string, _options: object, done: (error: unknown, result: unknown) => void) => done(undefined, {})) as never);
    expect(await storage.save(key, path)).toEqual({ key, sizeBytes: 7 });
    expect(upload.mock.calls[0][1]).toMatchObject({ type: 'authenticated', resource_type: 'raw', public_id: key });
    upload.mockImplementation(((_path: string, _options: object, done: (error: unknown) => void) => done({ message: 'Too large' })) as never);
    await expect(storage.save(key, path)).rejects.toThrow('Too large');
    await rm(directory, { recursive: true });
  });

  it('reads one through a link that expires, and says when it is gone', async () => {
    const fetched = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('zip', { headers: { 'content-length': '3' } }));
    const opened = await storage.open(key);
    expect(opened?.sizeBytes).toBe(3);
    const link = new URL(String(fetched.mock.calls[0][0]));
    expect(link.searchParams.get('type')).toBe('authenticated');
    expect(Number(link.searchParams.get('expires_at')) - Date.now() / 1000).toBeLessThanOrEqual(600);
    fetched.mockResolvedValue(new Response(null, { status: 404 }));
    expect(await storage.open(key)).toBeNull();
  });
});
