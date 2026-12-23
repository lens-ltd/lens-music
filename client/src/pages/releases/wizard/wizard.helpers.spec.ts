import { describe, expect, it } from 'vitest';
import {
  blockersIn,
  coverProblem,
  coverRefusal,
  firstBlockedStep,
  formatDuration,
  isLosslessFile,
  isWizardStep,
  settleOverlay,
  stepForIssue,
} from './wizard.helpers';
import { ReadinessIssue } from '@/types/models/release.types';

const issue = (overrides: Partial<ReadinessIssue>): ReadinessIssue => ({
  section: 'details',
  field: 'title',
  code: 'title.missing',
  message: 'Give the release a title.',
  severity: 'error',
  ...overrides,
});

describe('wizard helpers', () => {
  it('keeps an edit made while a save was in flight', () => {
    // "Day" was sent; the artist typed on to "Daybreak" before it returned.
    expect(settleOverlay({ title: 'Daybreak' }, { title: 'Day' }, { title: 'Daybreak' })).toEqual({
      title: 'Daybreak',
    });
    // Nothing changed since: the server copy is the truth again.
    expect(settleOverlay({ title: 'Day' }, { title: 'Day' }, {})).toEqual({});
    // Another field is still waiting to be saved.
    expect(
      settleOverlay({ title: 'Day', territories: ['RW'] }, { title: 'Day' }, { territories: ['RW'] }),
    ).toEqual({ territories: ['RW'] });
  });

  it('sends each issue to the step that fixes it', () => {
    expect(stepForIssue(issue({ section: 'music' }))).toBe('music');
    expect(stepForIssue(issue({ section: 'details' }))).toBe('details');
    expect(stepForIssue(issue({ section: 'system' }))).toBe('details');
    const issues = [
      issue({ section: 'details' }),
      issue({ section: 'music', code: 'cover.missing' }),
      issue({ section: 'details', code: 'releaseDate.soon', severity: 'warning' }),
    ];
    expect(firstBlockedStep(issues)).toBe('music');
    expect(blockersIn(issues)).toHaveLength(2);
    expect(blockersIn(issues, 'details')).toHaveLength(1);
    expect(firstBlockedStep([issues[2]])).toBeNull();
  });

  it('reads the step from the address and ignores anything else', () => {
    expect(isWizardStep('review')).toBe(true);
    expect(isWizardStep('stores')).toBe(false);
    expect(isWizardStep(null)).toBe(false);
  });

  it('formats a track length', () => {
    expect(formatDuration(221000)).toBe('3:41');
    expect(formatDuration(59499)).toBe('0:59');
    expect(formatDuration(0)).toBe('—');
    expect(formatDuration(undefined)).toBe('—');
  });

  it('accepts only lossless audio', () => {
    expect(isLosslessFile({ name: 'a.WAV', type: '' })).toBe(true);
    expect(isLosslessFile({ name: 'a.flac', type: 'audio/flac' })).toBe(true);
    expect(isLosslessFile({ name: 'a.mp3', type: 'audio/mpeg' })).toBe(false);
  });

  it('checks a cover before it is uploaded', () => {
    expect(coverProblem({ type: 'image/png', width: 3000, height: 3000 })).toBeNull();
    expect(coverProblem({ type: 'image/webp', width: 3000, height: 3000 })).toBe('format');
    expect(coverProblem({ type: 'image/jpeg', width: 3000, height: 2800 })).toBe('square');
    expect(coverProblem({ type: 'image/jpeg', width: 1400, height: 1400 })).toBe('size');
    expect(coverProblem({ type: 'image/jpeg', width: 7000, height: 7000 })).toBe('tooBig');
    expect(coverProblem({ type: 'image/png', width: 3000, height: 3000, bytes: 21 * 1024 * 1024 })).toBe('tooHeavy');
  });

  it('knows why the server refused a cover', () => {
    expect(coverRefusal({ status: 400, data: { code: 'cover.color' } })).toBe('color');
    expect(coverRefusal({ status: 413, data: {} })).toBe('tooHeavy');
    expect(coverRefusal({ status: 409, data: { message: 'Locked' } })).toBeNull();
  });
});
