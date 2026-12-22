import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  mutation,
  release,
  renderStep,
  track,
  wizardValue,
} from '../wizard/wizard.test-utils';
import MusicStep from './MusicStep';

const wizard = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock('../wizard/wizard.context', () => ({ useWizard: () => wizard.current }));
vi.mock('@/state/api/apiMutationSlice', async () => {
  const utils = await import('../wizard/wizard.test-utils');
  return {
    useDeleteTrackMutation: () => utils.mutation(),
    useReorderTracksMutation: () => utils.mutation(),
    useUploadReleaseCoverArtMutation: () => utils.mutation(),
  };
});

beforeEach(() => {
  wizard.current = wizardValue(release(), [], { step: 'music' });
});
afterEach(cleanup);

describe('MusicStep', () => {
  it('shows each track with what the server measured', () => {
    renderStep(<MusicStep />);
    expect(screen.getByText('Night bus')).toBeTruthy();
    expect(screen.getByText('WAV · 44.1 kHz · 16-bit')).toBeTruthy();
    expect(screen.getByText('3:41')).toBeTruthy();
  });

  it('says a file is still being checked, and why one failed', () => {
    const tracks = [track(), track({ id: 'track-2' as never, title: 'Last stop', trackNumber: 2 })];
    wizard.current = wizardValue(
      release({ tracks }),
      [
        { section: 'music', field: 'tracks.track-1.audio', code: 'audio.processing', message: 'Still being checked.', severity: 'error', trackId: 'track-1' },
        { section: 'music', field: 'tracks.track-2.audio', code: 'audio.sampleRate', message: '“Last stop” must be at least 44.1 kHz.', severity: 'error', trackId: 'track-2' },
      ],
      { step: 'music' },
    );
    renderStep(<MusicStep />);
    expect(screen.getByText('Checking the file')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('must be at least 44.1 kHz');
  });

  it('hands dropped files to the upload queue and shows their progress', async () => {
    const add = vi.fn();
    wizard.current = wizardValue(release(), [], {
      step: 'music',
      uploads: {
        items: [
          { id: 'u1', name: 'Dawn.wav', size: 10, progress: 40, status: 'uploading' },
          { id: 'u2', name: 'notes.mp3', size: 10, progress: 0, status: 'failed', error: 'format' },
        ],
        add,
        retry: vi.fn(),
        dismiss: vi.fn(),
        isUploading: true,
        canRetry: () => false,
      },
    });
    const { container } = renderStep(<MusicStep />);
    expect(screen.getByRole('progressbar', { name: 'Uploading Dawn.wav' }).getAttribute('aria-valuenow')).toBe('40');
    expect(screen.getByText('Not a WAV or FLAC file.')).toBeTruthy();

    const input = container.querySelector<HTMLInputElement>('[data-field="tracks"] input[type="file"]')!;
    const file = new File(['x'], 'Dawn.wav', { type: 'audio/wav' });
    await userEvent.upload(input, file);
    expect(add).toHaveBeenCalledWith([file]);
  });

  it('has one primary button, and it only moves on', async () => {
    renderStep(<MusicStep />);
    const buttons = screen.getAllByRole('button', { name: 'Continue' });
    expect(buttons).toHaveLength(1);
    await userEvent.click(buttons[0]);
    expect(wizard.current.goToStep).toHaveBeenCalledWith('details');
    expect(mutation).toBeDefined();
  });
});
