import { iconButtonClassName } from '@/constants/input.constants';
import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';
import { useMarkNotificationsReadMutation } from '@/state/api/apiMutationSlice';
import { apiQuerySlice, useFetchNotificationsQuery } from '@/state/api/apiQuerySlice';
import { useAppDispatch } from '@/state/hooks';
import { formatDate } from '@/utils/strings.helper';
import { useEffect } from 'react';
import { LuBell } from 'react-icons/lu';
import { Link } from 'react-router-dom';

const CHECK_EVERY_MS = 60_000;

/** The bell: what happened to a person's releases, artists, splits and payouts (UI-6). */
const NotificationsMenu = ({
  isOpen,
  onToggle,
  onClose,
  className,
}: {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  className?: string;
}) => {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const { data, isError, refetch } = useFetchNotificationsQuery(undefined, {
    pollingInterval: CHECK_EVERY_MS,
  });
  const [markRead] = useMarkNotificationsReadMutation();
  const rows = data?.data.rows ?? [];
  const unread = data?.data.unread ?? 0;
  const newest = rows[0]?.createdAt;

  // Seen once the list closes, so the marks stay while it is being read.
  useEffect(() => {
    if (!isOpen || !unread || !newest) return;
    return () => {
      void markRead(newest);
      // The cache too: the next page draws its own bell before it asks again.
      dispatch(
        apiQuerySlice.util.updateQueryData('fetchNotifications', undefined, ({ data: shown }) => {
          shown.unread = 0;
          shown.rows.forEach((row) => {
            row.readAt ??= new Date().toISOString();
          });
        }),
      );
    };
  }, [isOpen, unread, newest, markRead, dispatch]);

  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        className={cn(iconButtonClassName, 'relative size-8')}
        aria-label={unread > 0 ? t('bell.unread', { count: unread }) : t('nav.notifications')}
        aria-expanded={isOpen}
        aria-controls="notifications-panel"
        onClick={() => {
          if (!isOpen) void refetch();
          onToggle();
        }}
      >
        <LuBell className="size-4" aria-hidden="true" />
        {unread > 0 && (
          <span
            className="absolute top-1.5 right-1.5 size-2 rounded-full bg-(--signal) ring-2 ring-(--paper)"
            aria-hidden="true"
          />
        )}
      </button>
      {isOpen && (
        <section
          id="notifications-panel"
          aria-label={t('nav.notifications')}
          className="absolute right-0 z-10 mt-2 w-[min(22rem,calc(100vw-5rem))] rounded-md bg-(--paper) shadow-(--shadow-menu)"
        >
          <header className="flex items-center justify-between gap-3 border-b border-(--line) px-4 py-3">
            <h2 className="type-card-title text-(--ink)">{t('nav.notifications')}</h2>
            <Link
              to="/settings/notifications"
              onClick={onClose}
              className="type-body text-(--signal) link-sweep"
            >
              {t('bell.settings')}
            </Link>
          </header>
          {rows.length === 0 ? (
            <p className="px-4 py-6 type-body text-(--muted)">
              {t(isError ? 'bell.error' : 'bell.empty')}
            </p>
          ) : (
            <ul className="max-h-[min(26rem,70vh)] divide-y divide-(--line-soft) overflow-y-auto">
              {rows.map((row) => (
                <li key={row.id}>
                  <Link
                    to={row.path}
                    onClick={onClose}
                    className="flex gap-3 px-4 py-3 transition-colors hover:bg-(--surface)"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block type-body text-(--ink) [overflow-wrap:anywhere]">
                        {t(`bell.kind.${row.kind}`, { subject: row.subject })}
                      </span>
                      <span className="block type-meta">
                        {formatDate(row.createdAt, 'D MMM YYYY, HH:mm')}
                      </span>
                    </span>
                    {!row.readAt && (
                      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-(--signal)">
                        <span className="sr-only">{t('bell.new')}</span>
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
};

export default NotificationsMenu;
