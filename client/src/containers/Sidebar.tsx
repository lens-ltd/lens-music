import { useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/state/hooks';
import { setSidebarOpen } from '@/state/features/sidebarSlice';
import {
  findActiveSidebarPath,
  getSidebarGroupsForUser,
} from '@/constants/sidebar.constants';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/hooks/auth/usePermissions';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import ActingAsSelect from './ActingAsSelect';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import LensLogo from '/logo-mark.png';

import { LuChevronsLeft, LuChevronsRight, LuSearch } from 'react-icons/lu';
import { Icon } from '@/components/ui/icon';
import { useI18n } from '@/i18n/i18n';

interface SidebarProps {
  onOpenSearch: () => void;
}

const MOBILE_QUERY = '(max-width: 639px)';

/**
 * Light navigation rail. From 640px it is always on screen, 224px open or 56px
 * collapsed. Below that it slides over the page from the top bar's menu button.
 */
const Sidebar = ({ onOpenSearch }: SidebarProps) => {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const sidebarOpen = useAppSelector((state) => state.sidebar.isOpen);
  const permissions = usePermissions();
  const { isLabel, isOwner } = useWorkspace();
  const groups = useMemo(
    () => getSidebarGroupsForUser(permissions, { isLabel, isOwner }),
    [permissions, isLabel, isOwner],
  );
  const activePath = findActiveSidebarPath(groups, pathname);

  // A phone starts with the rail closed, and closes it again after each move.
  useEffect(() => {
    const mobileViewport = window.matchMedia(MOBILE_QUERY);
    const closeOnMobile = (event: MediaQueryListEvent | MediaQueryList) => {
      if (event.matches) dispatch(setSidebarOpen(false));
    };
    closeOnMobile(mobileViewport);
    mobileViewport.addEventListener('change', closeOnMobile);
    return () => mobileViewport.removeEventListener('change', closeOnMobile);
  }, [dispatch]);

  useEffect(() => {
    if (window.matchMedia(MOBILE_QUERY).matches) dispatch(setSidebarOpen(false));
  }, [pathname, dispatch]);

  const rowClass = (isActive: boolean) =>
    cn(
      'flex h-8 items-center gap-2.5 rounded-md type-body transition-colors duration-(--dur-state)',
      sidebarOpen ? 'px-2' : 'justify-center px-0',
      isActive
        ? 'bg-(--surface) text-(--ink)'
        : 'text-(--muted) hover:bg-(--surface) hover:text-(--ink)',
    );

  return (
    <>
      {sidebarOpen && (
        <button
          type="button"
          aria-label={t('nav.collapseSidebar')}
          className="fixed inset-0 z-40 cursor-default bg-(--overlay) sm:hidden"
          onClick={() => dispatch(setSidebarOpen(false))}
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-(--line) bg-(--surface-sunken) transition-[width,translate] duration-200 ease-[cubic-bezier(0,0,1,1)]',
          sidebarOpen
            ? 'w-(--nav-open)'
            : 'w-(--nav-collapsed) max-sm:-translate-x-full',
        )}
        aria-label={t('nav.application')}
      >
        <header
          className={cn(
            'flex h-(--topbar) shrink-0 items-center',
            sidebarOpen ? 'px-4' : 'justify-center',
          )}
        >
          <Link
            to="/dashboard"
            className="flex items-center gap-2 rounded-md text-(--ink)"
            aria-label={t('nav.home')}
          >
            <img src={LensLogo} alt="" className="h-5 w-auto" />
            {sidebarOpen && <span className="type-body">Lens Music</span>}
          </Link>
        </header>

        <div className="flex flex-col gap-2 px-3 pb-2">
          <WorkspaceSwitcher expanded={sidebarOpen} />
          {sidebarOpen && <ActingAsSelect />}
          <button
            type="button"
            onClick={onOpenSearch}
            className={cn(
              'flex h-8 w-full cursor-pointer items-center gap-2 rounded-md border border-(--line) bg-(--paper) type-body text-(--muted) transition-colors duration-(--dur-state) hover:border-(--line-strong)',
              sidebarOpen ? 'px-2' : 'justify-center px-0',
            )}
            aria-label={t('nav.search')}
            title={t('nav.search')}
          >
            <LuSearch className="size-4 shrink-0" aria-hidden="true" />
            {sidebarOpen && (
              <>
                <span className="flex-1 text-left">{t('nav.search')}</span>
                <kbd className="type-meta font-sans">⌘K</kbd>
              </>
            )}
          </button>
        </div>

        <nav
          className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3 [scrollbar-width:thin]"
          aria-label={t('nav.main')}
        >
          {groups.map((group, index) => (
            <section
              key={group.labelKey ?? 'everyday'}
              className={index === 0 ? '' : 'mt-4'}
            >
              {group.labelKey && sidebarOpen && (
                <h2 className="px-2 pb-1 type-meta">{t(group.labelKey)}</h2>
              )}
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const isActive = activePath === item.path;
                  return (
                    <li key={item.path}>
                      <Link
                        to={item.path}
                        className={rowClass(isActive)}
                        title={sidebarOpen ? undefined : t(item.labelKey)}
                        aria-label={sidebarOpen ? undefined : t(item.labelKey)}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <Icon icon={item.icon} className="size-4 shrink-0" />
                        {sidebarOpen && (
                          <span className="truncate">{t(item.labelKey)}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>

        <footer className="hidden shrink-0 px-3 pb-3 sm:block">
          <button
            type="button"
            onClick={() => dispatch(setSidebarOpen(!sidebarOpen))}
            className={cn(rowClass(false), 'w-full cursor-pointer')}
            aria-label={
              sidebarOpen ? t('nav.collapseSidebar') : t('nav.expandSidebar')
            }
            aria-expanded={sidebarOpen}
          >
            <Icon
              icon={sidebarOpen ? LuChevronsLeft : LuChevronsRight}
              className="size-4 shrink-0"
            />
            {sidebarOpen && <span>{t('nav.collapseSidebar')}</span>}
          </button>
        </footer>
      </aside>
    </>
  );
};

export default Sidebar;
