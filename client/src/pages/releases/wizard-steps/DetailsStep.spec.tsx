import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { release, renderStep, track, wizardValue } from '../wizard/wizard.test-utils';
import DetailsStep from './DetailsStep';

const wizard = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const addCredit = vi.hoisted(() => ({ trigger: undefined as unknown as ReturnType<typeof vi.fn> }));
vi.mock('@/hooks/workspaces/useWorkspace', () => ({
  useWorkspace: () => ({ active: { id: 'workspace-1' } }),
}));
vi.mock('../wizard/wizard.context', () => ({ useWizard: () => wizard.current }));
// As with the real hooks, each trigger keeps its identity between renders.
vi.mock('@/state/api/apiMutationSlice', async () => {
  const utils = await import('../wizard/wizard.test-utils');
  const credit = utils.mutation();
  const remove = utils.mutation();
  const update = utils.mutation();
  const create = utils.mutation({ data: { id: 'new' } });
  addCredit.trigger = credit[0];
  return {
    useCreateBulkTrackContributorsMutation: () => credit,
    useDeleteTrackContributorMutation: () => remove,
    useUpdateTrackMutation: () => update,
    useCreateContributorMutation: () => create,
  };
});
vi.mock('@/state/api/apiQuerySlice', async () => {
  const utils = await import('../wizard/wizard.test-utils');
  const contributors = utils.lazyQuery({ data: { rows: [{ id: 'artist-1', name: 'Imena' }] } });
  const genres = utils.lazyQuery({ data: [{ id: 'genre-1', name: 'Afrobeats' }] });
  return {
    useLazyFetchContributorsQuery: () => contributors,
    useLazyFetchGenresQuery: () => genres,
  };
});

beforeEach(() => {
  addCredit.trigger.mockClear();
  wizard.current = wizardValue(
    release({ tracks: [track(), track({ id: 'track-2' as never, title: 'Last stop', trackNumber: 2 })] }),
  );
});
afterEach(cleanup);

describe('DetailsStep', () => {
  it('saves the title as it is typed', async () => {
    renderStep(<DetailsStep />);
    await userEvent.type(screen.getByLabelText('Title'), '!');
    expect(wizard.current.save).toHaveBeenCalledWith({ title: 'Daybreak!' });
  });

  it('defaults to as soon as possible and shows the date that means', () => {
    renderStep(<DetailsStep />);
    const asap = screen.getByRole('radio', { name: /As soon as possible/ }) as HTMLInputElement;
    expect(asap.checked).toBe(true);
    expect(screen.getByText('around 29 Dec 2026')).toBeTruthy();
  });

  it('switches to a chosen date starting from the earliest one', async () => {
    renderStep(<DetailsStep />);
    await userEvent.click(screen.getByRole('radio', { name: 'On a date' }));
    expect(wizard.current.save).toHaveBeenCalledWith({
      releaseAsap: false,
      digitalReleaseDate: '2026-12-29',
    });
  });

  it('warns about a date inside the lead time without blocking', () => {
    wizard.current = wizardValue(
      release({ releaseAsap: false, digitalReleaseDate: '2026-12-24' }),
      [
        { section: 'details', field: 'releaseDate', code: 'releaseDate.soon', message: 'Stores usually need 7 days. A date this close may not be met.', severity: 'warning' },
      ],
    );
    renderStep(<DetailsStep />);
    expect(screen.getByText(/Stores usually need 7 days/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('credits the main artist as the writer of every track in one click', async () => {
    renderStep(<DetailsStep />);
    await userEvent.click(screen.getByRole('button', { name: 'Main artist wrote every track' }));
    await waitFor(() => expect(addCredit.trigger).toHaveBeenCalledTimes(2));
    expect(addCredit.trigger).toHaveBeenCalledWith({
      trackId: 'track-2',
      contributorId: 'artist-1',
      roles: ['SONGWRITER'],
    });
    expect(wizard.current.refresh).toHaveBeenCalled();
  });

  it('never asks for stores or countries', () => {
    renderStep(<DetailsStep />);
    expect(screen.queryByText(/stores/i)).toBeNull();
    expect(screen.queryByText(/countr/i)).toBeNull();
  });
});
