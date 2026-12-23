import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { usePermissions } from '@/hooks/auth/usePermissions';
import { useSignOut } from '@/hooks/auth/useSignOut';
import { setSidebarOpen } from '@/state/features/sidebarSlice';
import { useAppDispatch, useAppSelector } from '@/state/hooks';
import {
  getQuickCreateForUser,
  QuickCreateEntry,
} from '@/constants/sidebar.constants';
import { iconButtonClassName } from '@/constants/input.constants';
import { cn } from '@/lib/utils';

import {
  LuChevronRight,
  LuHouse,
  LuLogOut,
  LuMenu,
  LuPlus,
  LuSettings,
} from 'react-icons/lu';
import NotificationsMenu from './NotificationsMenu';
import LanguageSelector from '@/components/inputs/LanguageSelector';
import { Icon } from '@/components/ui/icon';
import { useI18n } from '@/i18n/i18n';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface NavbarProps {
  /** Replaces the trail worked out from the address. */
  breadcrumb?: BreadcrumbItem[];
  /** Editor pages put their own actions here, before quick-create. */
  actions?: React.ReactNode;
  /** Shown in the middle of the bar, e.g. the wizard's steps. */
  center?: React.ReactNode;
  onCreate?: (entry: QuickCreateEntry) => void;
  /** Without the rail (the 404 page), the bar spans the window. */
  standalone?: boolean;
}

const SECTION_KEYS: Record<string, string> = {
  dashboard: 'nav.homePage',
  releases: 'nav.releases',
  contributors: 'nav.contributors',
  labels: 'nav.labels',
  lyrics: 'nav.lyrics',
  tracks: 'nav.tracks',
  stores: 'nav.stores',
  reports: 'nav.reports',
  earnings: 'nav.earnings',
  splits: 'nav.splits',
  payouts: 'nav.payouts',
  users: 'nav.users',
  roles: 'nav.roles',
  'audit-log': 'nav.auditLog',
  settings: 'nav.settings',
};

const LEAF_KEYS: Record<string, string> = {
  review: 'nav.review',
  verification: 'nav.verification',
  invitations: 'nav.invitations',
  create: 'breadcrumb.new',
  update: 'breadcrumb.edit',
  edit: 'breadcrumb.edit',
  wizard: 'breadcrumb.edit',
  memberships: 'breadcrumb.memberships',
  sync: 'breadcrumb.sync',
  security: 'nav.security',
  notifications: 'nav.notifications',
};

/** Section, then the named sub-pages in the address. Record ids are skipped. */
function useDerivedBreadcrumb(): BreadcrumbItem[] {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const [section, ...rest] = pathname.split('/').filter(Boolean);
  if (!section || section === 'dashboard' || !SECTION_KEYS[section]) return [];
  const trail: BreadcrumbItem[] = [
    { label: t(SECTION_KEYS[section]), to: `/${section}` },
  ];
  rest.forEach((segment) => {
    if (LEAF_KEYS[segment]) trail.push({ label: t(LEAF_KEYS[segment]) });
  });
  return trail;
}

function useDismiss(onDismiss: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) onDismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onDismiss]);
  return ref;
}

const menuClass = (isOpen: boolean) =>
  cn(
    'absolute right-0 z-10 mt-2 w-56 rounded-md bg-(--paper) p-1 shadow-(--shadow-menu) transition-[opacity,transform] duration-(--dur-menu)',
    isOpen
      ? 'pointer-events-auto translate-y-0 opacity-100'
      : 'pointer-events-none translate-y-[-4px] opacity-0',
  );

const menuItemClass =
  'flex h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left type-body text-(--ink) transition-colors hover:bg-(--surface)';

const Navbar = ({
  breadcrumb,
  actions,
  center,
  onCreate,
  standalone,
}: NavbarProps) => {
  const { user } = useAppSelector((state) => state.auth);
  const signOut = useSignOut();
  const sidebarOpen = useAppSelector((state) => state.sidebar.isOpen);
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const derived = useDerivedBreadcrumb();
  const trail = breadcrumb ?? derived;

  const [openMenu, setOpenMenu] = useState<'create' | 'bell' | 'account' | null>(null);
  const closeMenus = useRef(() => setOpenMenu(null)).current;
  const menusRef = useDismiss(closeMenus);
  const createEntries = getQuickCreateForUser(usePermissions());

  return (
    <header
      className={cn(
        'fixed top-0 right-0 z-30 h-(--topbar) border-b border-(--line) bg-(--paper) transition-[left] duration-200 ease-[cubic-bezier(0,0,1,1)]',
        standalone
          ? 'left-0'
          : sidebarOpen
            ? 'left-0 sm:left-(--nav-open)'
            : 'left-0 sm:left-(--nav-collapsed)',
      )}
    >
      <div className="flex h-full items-center gap-3 px-4 sm:px-6">
        {!standalone && (
          <button
            type="button"
            className={cn(iconButtonClassName, 'sm:hidden')}
            aria-label={t('nav.openMenu')}
            onClick={() => dispatch(setSidebarOpen(true))}
          >
            <LuMenu className="size-4" aria-hidden="true" />
          </button>
        )}

        <nav aria-label={t('breadcrumb.label')} className="min-w-0 flex-1">
          <ol className="flex min-w-0 items-center gap-1.5 type-body">
            <li className="flex shrink-0">
              <Link
                to="/dashboard"
                aria-label={t('nav.homePage')}
                className="rounded-md p-1 text-(--muted) transition-colors hover:text-(--ink)"
              >
                <LuHouse className="size-4" aria-hidden="true" />
              </Link>
            </li>
            {trail.map((item, index) => {
              const isLast = index === trail.length - 1;
              return (
                <Fragment key={`${item.label}-${index}`}>
                  <li
                    aria-hidden="true"
                    className={cn(
                      'flex shrink-0 text-(--line-strong)',
                      !isLast && 'max-sm:hidden',
                    )}
                  >
                    <LuChevronRight className="size-3.5" />
                  </li>
                  <li
                    className={cn(
                      'min-w-0',
                      isLast ? 'truncate' : 'shrink-0 max-sm:hidden',
                    )}
                  >
                    {item.to && !isLast ? (
                      <Link
                        to={item.to}
                        className="rounded-md text-(--muted) transition-colors hover:text-(--ink)"
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <span
                        className="text-(--ink)"
                        aria-current={isLast ? 'page' : undefined}
                      >
                        {item.label}
                      </span>
                    )}
                  </li>
                </Fragment>
              );
            })}
          </ol>
        </nav>

        {center && <div className="flex shrink-0 items-center">{center}</div>}

        <div ref={menusRef} className="flex shrink-0 items-center gap-1.5">
          {actions}
          {createEntries.length > 0 && onCreate && (
            <div className={cn('relative', actions && 'max-sm:hidden')}>
              <button
                type="button"
                className={cn(iconButtonClassName, 'size-8')}
                aria-label={t('create.menu')}
                aria-haspopup="menu"
                aria-expanded={openMenu === 'create'}
                onClick={() =>
                  setOpenMenu((current) => (current === 'create' ? null : 'create'))
                }
              >
                <LuPlus className="size-4" aria-hidden="true" />
              </button>
              <ul role="menu" className={menuClass(openMenu === 'create')}>
                {createEntries.map((entry) => (
                  <li role="none" key={entry.labelKey}>
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={openMenu === 'create' ? 0 : -1}
                      className={menuItemClass}
                      onClick={() => {
                        setOpenMenu(null);
                        onCreate(entry);
                      }}
                    >
                      <Icon icon={entry.icon} className="size-4 text-(--muted)" />
                      {t(entry.labelKey)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {user && !standalone && (
            <NotificationsMenu
              isOpen={openMenu === 'bell'}
              onToggle={() => setOpenMenu((current) => (current === 'bell' ? null : 'bell'))}
              onClose={closeMenus}
              className={actions ? 'max-sm:hidden' : undefined}
            />
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((current) => (current === 'account' ? null : 'account'))
              }
              className="flex size-8 cursor-pointer items-center justify-center overflow-hidden rounded-full"
              aria-label={t('nav.account')}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'account'}
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  className="size-7 rounded-full object-cover"
                  alt=""
                />
              ) : (
                <span className="flex size-7 items-center justify-center rounded-full bg-(--signal-soft) type-meta text-(--signal)">
                  {user?.name?.charAt(0) || 'U'}
                </span>
              )}
            </button>
            <div
              className={cn(menuClass(openMenu === 'account'), 'w-60')}
              role="menu"
            >
              <p className="px-2 pt-1.5 type-body text-(--ink) truncate">
                {user?.name || t('common.user')}
              </p>
              <p className="truncate px-2 pb-1.5 type-meta">{user?.email || ''}</p>
              <div className="px-1 pb-1">
                <LanguageSelector compact />
              </div>
              <Link
                to="/settings"
                role="menuitem"
                tabIndex={openMenu === 'account' ? 0 : -1}
                className={menuItemClass}
                onClick={() => setOpenMenu(null)}
              >
                <LuSettings className="size-4 text-(--muted)" aria-hidden="true" />
                {t('nav.settings')}
              </Link>
              <button
                type="button"
                role="menuitem"
                tabIndex={openMenu === 'account' ? 0 : -1}
                className={menuItemClass}
                onClick={() => {
                  setOpenMenu(null);
                  void signOut();
                }}
              >
                <LuLogOut className="size-4 text-(--muted)" aria-hidden="true" />
                {t('nav.signOut')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
