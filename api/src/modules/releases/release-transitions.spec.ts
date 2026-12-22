import { ConflictException } from '@nestjs/common';
import { ReleaseStatus } from '../../constants/release.constants';
import { UUID } from '../../types/common.types';
import {
  RELEASE_TRANSITIONS,
  canTransition,
  isReleaseEditable,
  transition,
} from './release-transitions';

const S = ReleaseStatus;
const ALL = Object.values(ReleaseStatus);

/** The whole table, spelled out, so a change to it has to change this test. */
const ALLOWED: Array<[ReleaseStatus, ReleaseStatus]> = [
  [S.DRAFT, S.VALIDATED],
  [S.DRAFT, S.REVIEW],
  [S.VALIDATED, S.DRAFT],
  [S.VALIDATED, S.REVIEW],
  [S.REVIEW, S.APPROVED],
  [S.REVIEW, S.DRAFT],
  [S.APPROVED, S.DELIVERING],
  [S.DELIVERING, S.DELIVERED],
  [S.DELIVERING, S.LIVE],
  [S.DELIVERED, S.LIVE],
  [S.DELIVERED, S.TAKEDOWN_REQUESTED],
  [S.LIVE, S.TAKEDOWN_REQUESTED],
  [S.TAKEDOWN_REQUESTED, S.TAKENDOWN],
];

const isAllowed = (from: ReleaseStatus, to: ReleaseStatus) =>
  ALLOWED.some(([f, t]) => f === from && t === to);

describe('release transitions', () => {
  it('has a row for every status', () => {
    expect(Object.keys(RELEASE_TRANSITIONS).sort()).toEqual([...ALL].sort());
  });

  it.each(ALLOWED)('allows %s -> %s', (from, to) => {
    const release = { status: from };
    expect(transition(release, to).status).toBe(to);
  });

  const forbidden = ALL.flatMap((from) =>
    ALL.filter((to) => !isAllowed(from, to)).map((to) => [from, to] as const),
  );

  it.each(forbidden)('refuses %s -> %s with a 409', (from, to) => {
    const release = { status: from };
    expect(canTransition(from, to)).toBe(false);
    expect(() => transition(release, to)).toThrow(ConflictException);
    expect(release.status).toBe(from);
  });

  it('never returns a failed or taken-down release to draft', () => {
    for (const from of [S.APPROVED, S.DELIVERING, S.DELIVERED, S.LIVE, S.TAKEDOWN_REQUESTED, S.TAKENDOWN]) {
      expect(canTransition(from, S.DRAFT)).toBe(false);
    }
  });

  it('records the actor', () => {
    const actor = { id: 'user-1' as UUID };
    const release: { status: ReleaseStatus; lastUpdatedById?: UUID } = { status: S.DRAFT };
    transition(release, S.REVIEW, actor);
    expect(release.lastUpdatedById).toBe('user-1');
  });

  it('treats only drafts and validated releases as editable', () => {
    expect(ALL.filter(isReleaseEditable)).toEqual([S.DRAFT, S.VALIDATED]);
  });
});
