import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppSelector } from '@/state/hooks';
import { useStartRelease } from '@/hooks/releases/useStartRelease';
import type { QuickCreateEntry } from '@/constants/sidebar.constants';
import { cn } from '@/lib/utils';
import EmailConfirmationBanner from '@/components/feedbacks/EmailConfirmationBanner';
import TwoStepBanner from '@/components/feedbacks/TwoStepBanner';
import CommandPalette from './CommandPalette';
import Navbar, { BreadcrumbItem } from './Navbar';
import Sidebar from './Sidebar';

interface UserLayoutProps {
  children: React.ReactNode;
  /**
   * `page` centres content up to 1280px on the white canvas. `editor` gives the
   * page the full width under the top bar, for a document with a side rail.
   */
  variant?: 'page' | 'editor' | 'card' | 'canvas';
  /** The record's own trail, e.g. Releases / Daybreak. */
  breadcrumb?: BreadcrumbItem[];
  /** Actions shown in the top bar (editor pages). */
  topbarActions?: React.ReactNode;
  /** Shown in the middle of the top bar. */
  topbarCenter?: React.ReactNode;
}

const UserLayout = ({
  children,
  variant = 'page',
  breadcrumb,
  topbarActions,
  topbarCenter,
}: UserLayoutProps) => {
  const { isOpen } = useAppSelector((state) => state.sidebar);
  const navigate = useNavigate();
  const { startRelease } = useStartRelease();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const create = useCallback(
    (entry: QuickCreateEntry) => {
      if (entry.action === 'create-release') {
        void startRelease();
        return;
      }
      if (entry.to) navigate(entry.to);
    },
    [navigate, startRelease],
  );

  return (
    <section className="min-h-screen w-full bg-(--canvas) text-(--ink)">
      <Sidebar onOpenSearch={() => setPaletteOpen(true)} />
      <Navbar
        breadcrumb={breadcrumb}
        actions={topbarActions}
        center={topbarCenter}
        onCreate={create}
      />
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onCreate={create}
      />
      <main
        className={cn(
          'min-h-screen pt-(--topbar) transition-[margin] duration-200 ease-[cubic-bezier(0,0,1,1)]',
          isOpen ? 'sm:ml-(--nav-open)' : 'sm:ml-(--nav-collapsed)',
        )}
      >
        <EmailConfirmationBanner />
        <TwoStepBanner />
        {variant === 'editor' ? (
          children
        ) : (
          <article className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
            {children}
          </article>
        )}
      </main>
    </section>
  );
};

export default UserLayout;
