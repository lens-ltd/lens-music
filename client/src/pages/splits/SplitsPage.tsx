import { useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import { ActionRow } from '@/components/layout/PageFooter';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import Modal from '@/components/modals/Modal';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';
import { useAnswerSplitMutation } from '@/state/api/apiMutationSlice';
import { useFetchMySplitsQuery } from '@/state/api/apiQuerySlice';
import { MySplit } from '@/types/models/split.types';
import { apiErrorMessage } from '@/utils/api-error';
import { formatBasisPoints } from '@/utils/percent';
import { formatDate } from '@/utils/strings.helper';

/** Shares of tracks that others offered the signed-in person. */
const SplitsPage = () => {
  const { t, language } = useI18n();
  const { data, error, refetch } = useFetchMySplitsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [answer, { isLoading }] = useAnswerSplitMutation();
  const [question, setQuestion] = useState<{ split: MySplit; accept: boolean } | null>(null);
  const splits = data?.data ?? [];
  const waiting = splits.filter(({ status }) => status === 'WAITING');
  const accepted = splits.filter(({ status, basisPoints }) => status === 'ACCEPTED' && basisPoints > 0);

  const send = async () => {
    if (!question) return;
    try {
      await answer({ id: question.split.id, accept: question.accept }).unwrap();
      toast.success(t(question.accept ? 'splits.mine.accepted' : 'splits.mine.declined'));
      setQuestion(null);
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t('splits.mine.error')));
    } finally {
      void refetch();
    }
  };

  const offer = (split: MySplit) =>
    split.basisPoints
      ? t('splits.mine.offer', { percent: formatBasisPoints(split.basisPoints, language) })
      : t('splits.mine.remove');

  const row = (split: MySplit) => (
    <li
      key={split.id}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-(--line-soft) py-4 first:pt-0 last:border-b-0 last:pb-0"
    >
      <div className="min-w-0 flex-1 basis-60">
        <p className="type-body text-(--ink) [overflow-wrap:anywhere]">{split.trackTitle}</p>
        <p className="type-meta">
          {t('splits.mine.about', {
            name: split.workspaceName,
            date: formatDate(split.effectiveFrom, 'D MMM YYYY'),
          })}
        </p>
        {split.status === 'ACCEPTED' && split.sheetStatus === 'WAITING' && (
          <p className="type-meta">{t('splits.mine.othersWaiting')}</p>
        )}
      </div>
      <p className="type-body text-(--ink)">{offer(split)}</p>
      {split.status === 'WAITING' && (
        <div className="flex w-full justify-between gap-2 sm:w-auto">
          <Button onClick={() => setQuestion({ split, accept: false })}>{t('splits.mine.decline')}</Button>
          <Button primary onClick={() => setQuestion({ split, accept: true })}>
            {t('splits.mine.accept')}
          </Button>
        </div>
      )}
    </li>
  );

  return (
    <UserLayout>
      <PageHeader title={t('nav.splits')} description={t('splits.mine.description')} />
      <div className="flex w-full flex-col gap-8">
        <SectionCard title={t('splits.mine.waiting')}>
          {error ? (
            <p className="type-body text-(--muted)">{apiErrorMessage(error, t('splits.loadError'))}</p>
          ) : waiting.length ? (
            <ul className="flex flex-col">{waiting.map(row)}</ul>
          ) : (
            <p className="type-body text-(--muted)">{t(data ? 'splits.mine.none' : 'common.loading')}</p>
          )}
        </SectionCard>
        {accepted.length > 0 && (
          <SectionCard title={t('splits.mine.yours')}>
            <ul className="flex flex-col">{accepted.map(row)}</ul>
          </SectionCard>
        )}
      </div>
      <Modal
        isOpen={question !== null}
        onClose={() => setQuestion(null)}
        heading={t(question?.accept ? 'splits.mine.acceptHeading' : 'splits.mine.declineHeading')}
      >
        <div className="flex flex-col gap-4">
          <p className="type-body text-(--ink)">
            {question && `${question.split.trackTitle}. ${offer(question.split)}.`}{' '}
            {t(question?.accept ? 'splits.mine.acceptBody' : 'splits.mine.declineBody')}
          </p>
          <ActionRow>
            <Button onClick={() => setQuestion(null)}>{t('common.cancel')}</Button>
            <Button
              primary={question?.accept}
              danger={!question?.accept}
              isLoading={isLoading}
              onClick={() => void send()}
            >
              {t(question?.accept ? 'splits.mine.accept' : 'splits.mine.decline')}
            </Button>
          </ActionRow>
        </div>
      </Modal>
    </UserLayout>
  );
};

export default SplitsPage;
