import { ReactNode } from 'react';
import PublicNavbar from './PublicNavbar';
import PublicFooter from './PublicFooter';

interface AuthLayoutProps {
  children: ReactNode;
}

/**
 * Shell for every auth page: a white page with one 360px form column. The
 * header and the form fill exactly one viewport, so the footer starts right
 * below the fold.
 */
const AuthLayout = ({ children }: AuthLayoutProps) => (
  <main className="flex flex-col bg-(--paper) text-(--ink)">
    <PublicNavbar variant="auth" />

    <section className="flex min-h-svh items-center justify-center px-5 pb-12 pt-[calc(64px+2.5rem)] sm:px-6">
      <div className="w-full max-w-90">{children}</div>
    </section>

    <PublicFooter />
  </main>
);

export default AuthLayout;
