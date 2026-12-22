import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Login from './Login';

const login = vi.fn();

vi.mock('../../state/api/apiMutationSlice', () => ({
  useLoginMutation: () => [login, { isLoading: false, isError: false, isSuccess: false }],
}));
vi.mock('@/state/hooks', () => ({
  useAppSelector: (selector: (state: unknown) => unknown) => selector({ auth: {} }),
}));
vi.mock('react-redux', () => ({ useDispatch: () => vi.fn() }));
vi.mock('@/components/layout/AuthLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock('@/i18n/i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
  useOptionalI18n: () => null,
}));

const renderLogin = () =>
  render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  );

const fields = () => ({
  email: screen.getByPlaceholderText('auth.emailPlaceholder') as HTMLInputElement,
  password: screen.getByPlaceholderText('auth.passwordPlaceholder') as HTMLInputElement,
  submit: screen.getByRole('button', { name: 'nav.signIn' }),
});

describe('Login', () => {
  beforeEach(() => login.mockReset());
  afterEach(cleanup);

  it('signs in with typed values', async () => {
    renderLogin();
    const { email, password, submit } = fields();

    await userEvent.type(email, 'artist@lens.test');
    await userEvent.type(password, 'secret-pass');
    await userEvent.click(submit);

    await waitFor(() =>
      expect(login).toHaveBeenCalledWith({ email: 'artist@lens.test', password: 'secret-pass' }),
    );
  });

  it('signs in with values set on the inputs without typing (FIX-9)', async () => {
    renderLogin();
    const { email, password, submit } = fields();

    // What a password manager or a script does: assign the value directly.
    // React hears nothing, so this used to submit two empty fields.
    email.value = 'artist@lens.test';
    password.value = 'secret-pass';
    await userEvent.click(submit);

    await waitFor(() =>
      expect(login).toHaveBeenCalledWith({ email: 'artist@lens.test', password: 'secret-pass' }),
    );
    expect(screen.queryByText('auth.emailRequired')).toBeNull();
    expect(screen.queryByText('auth.passwordRequired')).toBeNull();
  });

  it('picks up a filled value from a native change event', async () => {
    renderLogin();
    const { email, password, submit } = fields();

    email.value = 'artist@lens.test';
    fireEvent(email, new Event('change', { bubbles: true }));
    password.value = 'secret-pass';
    fireEvent(password, new Event('input', { bubbles: true }));
    await userEvent.click(submit);

    await waitFor(() =>
      expect(login).toHaveBeenCalledWith({ email: 'artist@lens.test', password: 'secret-pass' }),
    );
  });

  it('gives the browser the hints it needs to offer saved credentials', () => {
    renderLogin();
    const { email, password } = fields();

    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('autocomplete', 'username');
    expect(email).toHaveAttribute('name', 'email');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    expect(password).toHaveAttribute('name', 'password');
  });

  it('still refuses an empty form', async () => {
    renderLogin();
    await userEvent.click(fields().submit);

    expect(await screen.findByText('auth.emailRequired')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });
});
