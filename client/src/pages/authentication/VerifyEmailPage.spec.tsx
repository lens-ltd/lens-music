import { StrictMode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n/i18n';
import { messages } from '@/i18n/messages';
import VerifyEmailPage from './VerifyEmailPage';

const api = vi.hoisted(() => ({
  verify: undefined as unknown as ReturnType<typeof vi.fn>,
  signedIn: false,
  me: undefined as { emailVerified: boolean } | undefined,
}));
vi.mock('@/state/api/apiMutationSlice', () => ({
  useVerifyEmailMutation: () => [api.verify, { isLoading: false }],
}));
vi.mock('@/hooks/auth/useEmailConfirmation', () => ({
  useEmailConfirmation: () => ({
    signedIn: api.signedIn,
    resend: vi.fn(),
    isSending: false,
    refresh: () => Promise.resolve(api.me),
  }),
}));
vi.mock('@/components/layout/AuthLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

const answer = (result: Promise<unknown>) => vi.fn(() => ({ unwrap: () => result }));

const open = () => {
  Object.defineProperty(window.navigator, 'language', { value: 'en-GB', configurable: true });
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={['/auth/verify-email/abc']}>
        <I18nProvider messages={messages}>
          <Routes>
            <Route path="/auth/verify-email/:token" element={<VerifyEmailPage />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>
    </StrictMode>,
  );
};

beforeEach(() => {
  api.signedIn = false;
  api.me = undefined;
});
afterEach(cleanup);

describe('VerifyEmailPage', () => {
  it('uses the link once and sends a signed-out visitor to sign in', async () => {
    api.verify = answer(Promise.resolve({ message: 'ok' }));
    open();
    expect(await screen.findByText('Your email is confirmed')).toBeTruthy();
    expect(api.verify).toHaveBeenCalledTimes(1);
    expect(api.verify).toHaveBeenCalledWith({ token: 'abc' });
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/auth/login');
  });

  it('offers a new link for an expired one when signed in', async () => {
    api.signedIn = true;
    api.me = { emailVerified: false };
    api.verify = answer(Promise.reject({ status: 400, data: { message: 'expired' } }));
    open();
    expect(await screen.findByText('This link has expired')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send a new link' })).toBeTruthy();
  });

  it('tells a signed-out visitor with a used link how to get a new one', async () => {
    api.verify = answer(Promise.reject({ status: 404, data: { message: 'not valid' } }));
    open();
    expect(await screen.findByText('This link is not valid')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send a new link' })).toBeNull();
    expect(screen.getByText(/Sign in, then choose Send again/)).toBeTruthy();
  });

  it('says so when a used link belongs to an address that is confirmed', async () => {
    api.signedIn = true;
    api.me = { emailVerified: true };
    api.verify = answer(Promise.reject({ status: 404, data: { message: 'not valid' } }));
    open();
    expect(await screen.findByText('Your email is already confirmed')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to dashboard' })).toBeTruthy();
  });
});
