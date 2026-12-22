import { BadRequestException } from '@nestjs/common';
import { formatIsrc, IdentifiersService } from './identifiers.service';

const serviceWith = (env: Record<string, string | undefined>) =>
  new IdentifiersService(
    {} as never,
    { get: (key: string) => env[key] } as never,
  );

describe('IdentifiersService', () => {
  it('formats an ISRC as country, registrant, year and five digits', () => {
    expect(formatIsrc({ country: 'RW', registrant: 'A1B' }, 26, 42)).toBe('RWA1B2600042');
    expect(formatIsrc({ country: 'RW', registrant: 'A1B' }, 7, 99999)).toBe('RWA1B0799999');
  });

  it('has no registrant until both parts are configured and well formed', () => {
    expect(serviceWith({}).getIsrcRegistrant()).toBeNull();
    expect(serviceWith({ ISRC_COUNTRY: 'RW' }).getIsrcRegistrant()).toBeNull();
    expect(
      serviceWith({ ISRC_COUNTRY: 'RWA', ISRC_REGISTRANT: 'A1B' }).getIsrcRegistrant(),
    ).toBeNull();
    expect(
      serviceWith({ ISRC_COUNTRY: 'rw', ISRC_REGISTRANT: 'a1b' }).getIsrcRegistrant(),
    ).toEqual({ country: 'RW', registrant: 'A1B' });
  });

  it('assigns nothing without a registrant', async () => {
    const tracks = [{ id: 't1', discNumber: 1, trackNumber: 1 }] as never;
    await expect(serviceWith({}).assignIsrcs(tracks, new Date(), {} as never)).resolves.toBe(0);
  });

  it('accepts a typed UPC with spaces and rejects a bad check digit', () => {
    expect(IdentifiersService.normalizeUserUpc('0 36000 29145 2')).toBe('036000291452');
    expect(() => IdentifiersService.normalizeUserUpc('036000291453')).toThrow(BadRequestException);
    expect(() => IdentifiersService.normalizeUserUpc('LNS2026123456')).toThrow(BadRequestException);
  });

  it('accepts a typed ISRC with hyphens and rejects a malformed one', () => {
    expect(IdentifiersService.normalizeUserIsrc('rw-a1b-26-00001')).toBe('RWA1B2600001');
    expect(() => IdentifiersService.normalizeUserIsrc('RW-A1B-26-001')).toThrow(BadRequestException);
  });
});
