import { FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { errorCodeOf, twoStepError } from '@/components/auth/twoStep.helper';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import { ActionRow } from '@/components/layout/PageFooter';
import SectionCard from '@/components/layout/SectionCard';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import {
  useCancelAccountDeletionMutation,
  useExportAccountMutation,
  useRequestAccountDeletionMutation,
} from '@/state/api/apiMutationSlice';
import { useFetchAccountDeletionQuery, useFetchMfaQuery } from '@/state/api/apiQuerySlice';
import { apiErrorMessage } from '@/utils/api-error';
import { saveBlob } from '@/utils/download.helper';
import { formatMinor } from '@/utils/money';
import { formatDate } from '@/utils/strings.helper';

/** A copy of everything, and leaving (ACCT-6). */
const AccountSections = () => {
  const { t, language } = useI18n();
  const { data: mfa } = useFetchMfaQuery();
  const { data, isError, refetch } = useFetchAccountDeletionQuery(undefined, { refetchOnMountOrArgChange: true });
  const [exportAccount, exporting] = useExportAccountMutation();
  const [requestDeletion, requesting] = useRequestAccountDeletionMutation();
  const [cancelDeletion, cancelling] = useCancelAccountDeletionMutation();
  const [open, setOpen] = useState<'export' | 'delete'>();
  // Kept while the window closes, so its words do not change on the way out.
  const [shown, setShown] = useState<'export' | 'delete'>('export');
  const [form, setForm] = useState({ currentPassword: '', code: '' });
  const [problem, setProblem] = useState<string>();

  const deletion = data?.data;
  const usesCodes = Boolean(mfa?.data.isOn);
  const isDeleting = shown === 'delete';
  const blockers = deletion?.blockers ?? [];
  const canDelete = usesCodes && !blockers.length;

  const start = (which: 'export' | 'delete') => {
    setForm({ currentPassword: '', code: '' });
    setProblem(undefined);
    setShown(which);
    setOpen(which);
    if (which === 'delete') void refetch();
  };
  const change = (part: Partial<typeof form>) => {
    setForm({ ...form, ...part });
    setProblem(undefined);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const body = { currentPassword: form.currentPassword, code: form.code.trim() };
    try {
      if (isDeleting) {
        await requestDeletion(body).unwrap();
        toast.success(t('account.delete.asked'));
        void refetch();
      } else {
        const { data: copy } = await exportAccount(usesCodes ? body : { currentPassword: body.currentPassword }).unwrap();
        saveBlob(
          new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' }),
          `lens-music-${formatDate(new Date(), 'YYYY-MM-DD')}.json`,
        );
        toast.success(t('account.export.done'));
      }
      setOpen(undefined);
    } catch (error) {
      setProblem(
        /^(mfa|password)\./.test(errorCodeOf(error) ?? '')
          ? twoStepError(error, t)
          : apiErrorMessage(error, t('twoStep.error.other')),
      );
    }
  };

  const keep = async () => {
    try {
      await cancelDeletion().unwrap();
      toast.success(t('account.delete.cancelled'));
    } catch (error) {
      toast.error(apiErrorMessage(error, t('twoStep.error.other')));
    } finally {
      void refetch();
    }
  };

  const deletionText = () => {
    if (isError) return t('twoStep.loadFailed');
    if (deletion?.dueAt) return t('account.delete.due', { date: formatDate(deletion.dueAt, 'D MMM YYYY') });
    return t('account.delete.description', { days: deletion?.waitDays ?? 14 });
  };
  const blockerList = blockers.map(({ kind, workspace }) => (
    <li key={`${kind}${workspace ?? ''}`}>{t(`account.blocker.${kind}`, { workspace: workspace ?? '' })}</li>
  ));

  return (
    <>
      <SectionCard
        variant="open"
        title={t('account.export.title')}
        description={t('account.export.description')}
        bodyClassName="hidden"
        action={<Button onClick={() => start('export')}>{t('account.export.action')}</Button>}
      >
        {null}
      </SectionCard>
      <SectionCard
        variant="open"
        title={t('account.delete.title')}
        description={deletionText()}
        bodyClassName={deletion?.dueAt && blockers.length ? undefined : 'hidden'}
        action={
          deletion &&
          (deletion.dueAt ? (
            <Button isLoading={cancelling.isLoading} onClick={() => void keep()}>
              {t('account.delete.cancel')}
            </Button>
          ) : (
            <Button danger onClick={() => start('delete')}>
              {t('account.delete.action')}
            </Button>
          ))
        }
      >
        <ul className="flex max-w-[65ch] flex-col gap-1 type-body text-(--danger)">{blockerList}</ul>
      </SectionCard>

      <Modal
        isOpen={open !== undefined}
        onClose={() => setOpen(undefined)}
        heading={t(isDeleting ? 'account.delete.heading' : 'account.export.title')}
      >
        <form className="flex w-full flex-col gap-4" onSubmit={submit} noValidate>
          {!isDeleting && <p className="type-body text-(--ink)">{t('account.export.help')}</p>}
          {isDeleting && blockers.length > 0 && (
            <>
              <p className="type-body text-(--ink)">{t('account.delete.blocked')}</p>
              <ul className="flex list-disc flex-col gap-2 pl-5 type-body text-(--ink)">{blockerList}</ul>
            </>
          )}
          {isDeleting && !blockers.length && (
            <ul className="flex list-disc flex-col gap-2 pl-5 type-body text-(--ink)">
              <li>{t('account.delete.goes', { days: deletion?.waitDays ?? 14 })}</li>
              <li>{t('account.delete.stays')}</li>
              {Boolean(deletion?.liveReleases) && (
                <li>
                  {t(deletion?.liveReleases === 1 ? 'account.delete.liveOne' : 'account.delete.live', {
                    count: deletion?.liveReleases ?? 0,
                  })}
                </li>
              )}
              {Boolean(deletion?.balances.length) && (
                <li>
                  {t('account.delete.balance', {
                    amount: (deletion?.balances ?? [])
                      .map(({ amountMinor, currency }) => formatMinor(amountMinor, currency, language))
                      .join(', '),
                  })}
                </li>
              )}
            </ul>
          )}
          {isDeleting && !blockers.length && !usesCodes && (
            <p className="type-body text-(--danger)">{t('account.delete.needsCodes')}</p>
          )}
          {(!isDeleting || canDelete) && (
            <>
              <Input
                type="password"
                autoComplete="current-password"
                required
                label={t('auth.change.current')}
                value={form.currentPassword}
                onChange={(event) => change({ currentPassword: event.target.value })}
              />
              {usesCodes && (
                <Input
                  autoComplete="one-time-code"
                  required
                  label={t('twoStep.signIn.code')}
                  value={form.code}
                  onChange={(event) => change({ code: event.target.value })}
                />
              )}
            </>
          )}
          {problem && (
            <p role="alert" className="type-caption text-(--danger)">
              {problem}
            </p>
          )}
          <ActionRow>
            <Button onClick={() => setOpen(undefined)}>
              {t(!isDeleting || canDelete ? 'common.cancel' : 'common.close')}
            </Button>
            {(!isDeleting || canDelete) && (
              <Button
                submit
                primary={!isDeleting}
                danger={isDeleting}
                isLoading={exporting.isLoading || requesting.isLoading}
                disabled={!form.currentPassword || (usesCodes && !form.code.trim())}
              >
                {t(isDeleting ? 'account.delete.action' : 'account.export.action')}
              </Button>
            )}
          </ActionRow>
        </form>
      </Modal>
    </>
  );
};

export default AccountSections;
