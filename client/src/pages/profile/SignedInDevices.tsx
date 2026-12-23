import { useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import { ActionRow } from '@/components/layout/PageFooter';
import SectionCard from '@/components/layout/SectionCard';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useEndOtherSessionsMutation, useEndSessionMutation } from '@/state/api/apiMutationSlice';
import { useFetchSessionsQuery } from '@/state/api/apiQuerySlice';
import type { UserSession } from '@/types/models/user.types';
import { apiErrorMessage } from '@/utils/api-error';
import { describeDevice } from '@/utils/device.helper';
import { formatDate } from '@/utils/strings.helper';

/** Where the account is signed in, and ending any of it. */
const SignedInDevices = () => {
  const { t } = useI18n();
  const { data, isLoading, isError, refetch } = useFetchSessionsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [endSession, { isLoading: isEnding }] = useEndSessionMutation();
  const [endOthers, { isLoading: isEndingOthers }] = useEndOtherSessionsMutation();
  const [confirming, setConfirming] = useState(false);
  const [endingId, setEndingId] = useState<string>();

  const sessions = data?.data ?? [];

  const nameOf = ({ userAgent }: UserSession) => {
    const { browser, system } = describeDevice(userAgent);
    if (browser && system) return t('security.devices.name', { browser, system });
    return browser ?? system ?? t('security.devices.unknown');
  };

  const run = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast.success(done);
    } catch (error) {
      toast.error(apiErrorMessage(error, t('security.devices.endFailed')));
    } finally {
      setEndingId(undefined);
      setConfirming(false);
      void refetch();
    }
  };

  return (
    <SectionCard
      variant="open"
      title={t('security.devices.title')}
      description={t('security.devices.description')}
      action={
        sessions.length > 1 && (
          <Button onClick={() => setConfirming(true)}>{t('security.devices.endOthers')}</Button>
        )
      }
    >
      {isLoading ? (
        <p className="type-body text-(--muted)">{t('common.loading')}</p>
      ) : isError ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="type-body text-(--muted)">{t('security.devices.loadFailed')}</p>
          <Button onClick={() => void refetch()}>{t('common.tryAgain')}</Button>
        </div>
      ) : (
        <ul className="flex flex-col border-t border-(--line)">
          {sessions.map((session) => (
            <li
              key={session.id}
              className="flex min-h-15 flex-wrap items-center gap-x-4 gap-y-2 border-b border-(--line) py-3"
            >
              <div className="min-w-48 flex-1">
                <p className="type-body text-(--ink)">{nameOf(session)}</p>
                <p className="type-meta">
                  {session.isCurrent
                    ? t('security.devices.current')
                    : t('security.devices.lastUsed', { date: formatDate(session.lastUsedAt, 'D MMM YYYY, HH:mm') })}
                  {session.ip && <span className="ml-3">{t('security.devices.ip', { ip: session.ip })}</span>}
                </p>
              </div>
              {!session.isCurrent && (
                <Button
                  isLoading={isEnding && endingId === session.id}
                  onClick={() => {
                    setEndingId(session.id);
                    void run(() => endSession({ id: session.id }).unwrap(), t('security.devices.ended'));
                  }}
                  aria-label={t('security.devices.endNamed', { device: nameOf(session) })}
                >
                  {t('security.devices.end')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal isOpen={confirming} onClose={() => setConfirming(false)} heading={t('security.devices.endOthers')}>
        <div className="flex flex-col gap-4">
          <p className="type-body text-(--muted)">{t('security.devices.endOthersBody')}</p>
          <ActionRow>
            <Button onClick={() => setConfirming(false)}>{t('common.cancel')}</Button>
            <Button
              danger
              isLoading={isEndingOthers}
              onClick={() => void run(() => endOthers().unwrap(), t('security.devices.othersEnded'))}
            >
              {t('security.devices.endOthers')}
            </Button>
          </ActionRow>
        </div>
      </Modal>
    </SectionCard>
  );
};

export default SignedInDevices;
