import { audioReadUrl, parseAudioUrl, storedAudioUrl } from './audio-location';

const base = 'https://res.cloudinary.com/test/video';

describe('audio locations', () => {
  const environment = { ...process.env };
  beforeAll(() => Object.assign(process.env, { CLOUDINARY_CLOUD_NAME: 'test', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's' }));
  afterAll(() => {
    process.env = environment;
  });

  it('reads both kinds of address and keeps no signature', () => {
    const location = parseAudioUrl(`${base}/authenticated/s--AbC_-123--/v12/tracks/a/audio/b.wav`, 'test');
    expect(location).toEqual({ type: 'authenticated', version: '12', publicId: 'tracks/a/audio/b', format: 'wav' });
    expect(storedAudioUrl(location!, 'test')).toBe(`${base}/authenticated/v12/tracks/a/audio/b.wav`);
    expect(parseAudioUrl(`${base}/upload/v1/a%20b.flac`, 'test')).toMatchObject({ type: 'upload', publicId: 'a b' });
  });

  it.each([
    'https://evil.example/test/video/upload/v1/a.wav',
    'http://res.cloudinary.com/test/video/upload/v1/a.wav',
    'https://res.cloudinary.com/other/video/upload/v1/a.wav',
    'https://res.cloudinary.com/test/raw/upload/v1/a.wav',
    'not a url',
  ])('does not read %s', (url) => expect(parseAudioUrl(url, 'test')).toBeNull());

  it('signs private addresses only', () => {
    expect(audioReadUrl(`${base}/authenticated/v12/tracks/a.wav`)).toMatch(/\/authenticated\/s--[\w-]{8}--\/v12\/tracks\/a\.wav$/);
    expect(audioReadUrl(`${base}/upload/v12/tracks/a.wav`)).toBe(`${base}/upload/v12/tracks/a.wav`);
  });
});
