import { describe, expect, it } from 'vitest';
import {
  Contributor,
  ContributorType,
  ContributorVerificationStatus,
} from '@/types/models/contributor.types';
import { endsVerification, getContributorFormDefaults } from './contributorForm';

const contributor = {
  name: 'Ada Stone',
  displayName: 'Ada',
  type: ContributorType.INDIVIDUAL,
  isni: '0000000121032683',
  verificationStatus: ContributorVerificationStatus.VERIFIED,
} as Contributor;
const values = getContributorFormDefaults(contributor);

describe('endsVerification', () => {
  it('is false for an unchanged form and for details that are not checked', () => {
    expect(endsVerification(contributor, values)).toBe(false);
    expect(endsVerification(contributor, { ...values, country: 'KE', name: ' Ada Stone ' })).toBe(false);
    expect(endsVerification(contributor, { ...values, isni: '0000 0001 2103 2683' })).toBe(false);
    expect(endsVerification(contributor, { ...values, isni: '' })).toBe(false);
  });

  it('is true when the name, type or an identifier changes', () => {
    expect(endsVerification(contributor, { ...values, displayName: 'Famous Star' })).toBe(true);
    expect(endsVerification(contributor, { ...values, type: ContributorType.GROUP })).toBe(true);
    expect(endsVerification(contributor, { ...values, ipi: '00014107338' })).toBe(true);
  });

  it('is false when the contributor is not verified', () => {
    const waiting = { ...contributor, verificationStatus: ContributorVerificationStatus.NOT_VERIFIED };
    expect(endsVerification(waiting, { ...values, displayName: 'Famous Star' })).toBe(false);
  });
});
