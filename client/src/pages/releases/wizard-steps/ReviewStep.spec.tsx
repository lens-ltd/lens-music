import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { release, renderStep, wizardValue } from '../wizard/wizard.test-utils';
import ReviewStep from './ReviewStep';

const wizard = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const submit = vi.hoisted(() => ({ trigger: undefined as unknown as ReturnType<typeof vi.fn> }));
const navigate = vi.hoisted(() => vi.fn());
const account = vi.hoisted(() => ({ needsConfirmation: false, refresh: undefined as unknown as ReturnType<typeof vi.fn> }));
vi.mock('@/hooks/auth/useEmailConfirmation', () => ({
  useEmailConfirmation: () => ({
    signedIn: true,
    needsConfirmation: account.needsConfirmation,
    email: 'imena@example.com',
    resend: vi.fn(),
    isSending: false,
    refresh: account.refresh,
  }),
}));
vi.mock('../wizard/wizard.context', () => ({ useWizard: () => wizard.current }));
vi.mock('react-router-dom', async (original) => ({
  ...(await original<typeof import('react-router-dom')>()),
  useNavigate: () => navigate,
}));
vi.mock('@/state/api/apiMutationSlice', async () => {
  const utils = await import('../wizard/wizard.test-utils');
  const hook = utils.mutation({ data: { valid: true, issues: [], errors: [] } });
  submit.trigger = hook[0];
  return { useSubmitReleaseMutation: () => hook };
});

const TITLE_MISSING = {
  section: 'details' as const,
  field: 'title',
  code: 'title.missing',
  message: 'Give the release a title.',
  severity: 'error' as const,
};

beforeEach(() => {
  submit.trigger.mockClear();
  navigate.mockClear();
  account.needsConfirmation = false;
  account.refresh = vi.fn();
  wizard.current = wizardValue(release(), [], { step: 'review' });
});
afterEach(cleanup);

describe('ReviewStep', () => {
  it('shows the defaults in words, not as form fields', () => {
    renderStep(<ReviewStep />);
    expect(screen.getByText('Worldwide')).toBeTruthy();
    expect(screen.getByText('Every store, and new ones as they are added')).toBeTruthy();
    expect(screen.getByText('Assigned by Lens when you submit')).toBeTruthy();
    expect(screen.getByText(/© \d{4} Imena · ℗ \d{4} Imena/)).toBeTruthy();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('cannot be submitted until the rights are confirmed', async () => {
    renderStep(<ReviewStep />);
    const button = screen.getByRole('button', { name: 'Submit for review' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    await userEvent.click(screen.getByRole('checkbox', { name: /I own or control the rights/ }));
    expect(button.disabled).toBe(false);
    await userEvent.click(button);

    await waitFor(() =>
      expect(submit.trigger).toHaveBeenCalledWith({ id: 'release-1', rightsConfirmed: true }),
    );
    expect(wizard.current.flush).toHaveBeenCalled();
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/releases/release-1/submitted', { replace: true }),
    );
  });

  it('lists what is missing as links to the field and keeps submit off', async () => {
    wizard.current = wizardValue(release({ title: '' }), [TITLE_MISSING], { step: 'review' });
    renderStep(<ReviewStep />);

    expect(screen.getByText('Fix these before you submit (1)')).toBeTruthy();
    await userEvent.click(screen.getByRole('checkbox', { name: /I own or control the rights/ }));
    expect((screen.getByRole('button', { name: 'Submit for review' }) as HTMLButtonElement).disabled).toBe(true);

    await userEvent.click(screen.getByRole('button', { name: 'Give the release a title.' }));
    expect(wizard.current.focusField).toHaveBeenCalledWith(TITLE_MISSING);
  });

  it('waits for uploads that are still running', async () => {
    wizard.current = wizardValue(release(), [], {
      step: 'review',
      uploads: { items: [], isUploading: true, add: vi.fn(), retry: vi.fn(), dismiss: vi.fn(), canRetry: () => true },
    });
    renderStep(<ReviewStep />);
    await userEvent.click(screen.getByRole('checkbox', { name: /I own or control the rights/ }));
    expect((screen.getByRole('button', { name: 'Submit for review' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Files are still uploading/)).toBeTruthy();
  });

  it('keeps submit off and says why while the email is not confirmed', async () => {
    account.needsConfirmation = true;
    renderStep(<ReviewStep />);
    await userEvent.click(screen.getByRole('checkbox', { name: /I own or control the rights/ }));
    expect((screen.getByRole('button', { name: 'Submit for review' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Confirm your email before you submit/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send again' })).toBeTruthy();
  });

  it('checks the account again when the API refuses an unconfirmed email', async () => {
    submit.trigger.mockImplementationOnce(() => ({
      unwrap: () =>
        Promise.reject({ status: 403, data: { message: 'Confirm your email', code: 'email.unverified' } }),
    }));
    renderStep(<ReviewStep />);
    await userEvent.click(screen.getByRole('checkbox', { name: /I own or control the rights/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(account.refresh).toHaveBeenCalled());
    expect(navigate).not.toHaveBeenCalled();
  });

  it('has exactly one primary button', () => {
    renderStep(<ReviewStep />);
    expect(screen.getAllByRole('button', { name: /Submit for review|Continue/ })).toHaveLength(1);
  });
});
