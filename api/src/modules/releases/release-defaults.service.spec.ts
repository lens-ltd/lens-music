import { ReleaseType } from '../../constants/release.constants';
import {
  earliestReleaseDate,
  ReleaseDefaultsService,
  resolveReleaseType,
} from './release-defaults.service';

describe('release defaults', () => {
  it('offers today plus the lead time as the earliest date', () => {
    expect(earliestReleaseDate(new Date('2026-12-22T21:30:00Z'), 7)).toBe('2026-12-29');
    expect(earliestReleaseDate(new Date('2026-12-28T00:00:00Z'), 7)).toBe('2027-01-04');
    expect(earliestReleaseDate(new Date('2026-12-22T10:00:00Z'), 0)).toBe('2026-12-22');
  });

  it('sets the type from the number of tracks', () => {
    expect(resolveReleaseType(undefined, 1)).toBe(ReleaseType.SINGLE);
    expect(resolveReleaseType(undefined, 3)).toBe(ReleaseType.SINGLE);
    expect(resolveReleaseType(undefined, 4)).toBe(ReleaseType.EP);
    expect(resolveReleaseType(undefined, 6)).toBe(ReleaseType.EP);
    expect(resolveReleaseType(undefined, 7)).toBe(ReleaseType.ALBUM);
  });

  it('keeps a chosen type that fits and replaces one that does not', () => {
    expect(resolveReleaseType(ReleaseType.MIXTAPE, 5)).toBe(ReleaseType.MIXTAPE);
    expect(resolveReleaseType(ReleaseType.COMPILATION, 12)).toBe(ReleaseType.COMPILATION);
    expect(resolveReleaseType(ReleaseType.SINGLE, 5)).toBe(ReleaseType.EP);
    expect(resolveReleaseType(ReleaseType.ALBUM, 2)).toBe(ReleaseType.SINGLE);
    expect(resolveReleaseType(ReleaseType.EP, 0)).toBe(ReleaseType.EP);
  });

  it('reads the lead time from config and falls back to seven days', () => {
    const service = (value: unknown) =>
      new ReleaseDefaultsService({ get: () => value } as never, {} as never);
    expect(service('14').leadTimeDays).toBe(14);
    expect(service(undefined).leadTimeDays).toBe(7);
    expect(service('soon').leadTimeDays).toBe(7);
  });
});
