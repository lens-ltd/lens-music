import { useState } from 'react';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import { ActionRow } from '@/components/layout/PageFooter';
import SectionCard from '@/components/layout/SectionCard';
import Modal from '@/components/modals/Modal';
import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import { useI18n } from '@/i18n/i18n';
import { usePostReportMutation, useUndoReportPostingMutation } from '@/state/api/apiMutationSlice';
import { ReportDetail, ReportPosting } from '@/types/models/report.types';
import { apiErrorMessage } from '@/utils/api-error';
import { formatDate, formatNumbers } from '@/utils/strings.helper';

type Question = { kind: 'post' } | { kind: 'undo'; posting: ReportPosting };

/** Moves a report's sales into the accounts of their owners, and back out after a mistake. */
const ReportAccounts = ({ report, onChange }: { report: ReportDetail; onChange: () => unknown }) => {
  const { t, language } = useI18n();
  const canPost = useCan()(PERMISSIONS.MANAGE_PAYOUTS);
  const [question, setQuestion] = useState<Question | null>(null);
  const [postReport, posting] = usePostReportMutation();
  const [undoPosting, undoing] = useUndoReportPostingMutation();
  const count = (value: number) => formatNumbers(value, language);

  const confirm = async () => {
    if (!question) return;
    try {
      if (question.kind === 'post') await postReport(report.id).unwrap();
      else await undoPosting({ id: report.id, postingId: question.posting.id }).unwrap();
      toast.success(t(`reports.${question.kind}.success`));
      setQuestion(null);
      await onChange();
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t(`reports.${question.kind}.error`)));
    }
  };

  const state = report.readyCount
    ? t('reports.accounts.ready', { count: count(report.readyCount) })
    : t(report.matchedCount ? 'reports.accounts.done' : 'reports.accounts.nothing');

  return (
    <SectionCard
      title={t('reports.accounts')}
      description={t('reports.accounts.hint')}
      action={
        canPost && report.readyCount > 0 ? (
          <Button primary onClick={() => setQuestion({ kind: 'post' })}>
            {t('reports.post.action')}
          </Button>
        ) : undefined
      }
    >
      <p className="type-body text-(--ink)">{state}</p>
      {report.postings.length > 0 && (
        <ul className="mt-4 flex flex-col">
          {report.postings.map((entry) => (
            <li
              key={entry.id}
              className="flex min-h-12 items-center justify-between gap-4 border-t border-(--line-soft) py-2 type-body"
            >
              <span className={entry.undoneAt ? 'text-(--muted)' : 'text-(--ink)'}>
                {entry.undoneAt
                  ? t('reports.accounts.undone', { date: formatDate(entry.undoneAt, 'D MMM YYYY, HH:mm') })
                  : t('reports.accounts.posting', {
                      count: count(entry.lineCount),
                      date: formatDate(entry.createdAt, 'D MMM YYYY, HH:mm'),
                    })}
              </span>
              {canPost && !entry.undoneAt && (
                <Button onClick={() => setQuestion({ kind: 'undo', posting: entry })}>
                  {t('reports.undo.action')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={question !== null}
        onClose={() => setQuestion(null)}
        heading={question ? t(`reports.${question.kind}.heading`) : ''}
      >
        <div className="flex flex-col gap-4">
          <p className="type-body text-(--ink)">
            {question?.kind === 'undo'
              ? t('reports.undo.body', { count: count(question.posting.lineCount) })
              : t('reports.post.body')}
          </p>
          {question?.kind === 'post' && report.issues.length > 0 && (
            <p className="type-body text-(--danger)">{t('reports.post.check')}</p>
          )}
          <ActionRow>
            <Button onClick={() => setQuestion(null)}>{t('common.cancel')}</Button>
            <Button
              primary={question?.kind === 'post'}
              danger={question?.kind === 'undo'}
              isLoading={posting.isLoading || undoing.isLoading}
              onClick={() => void confirm()}
            >
              {t(question?.kind === 'undo' ? 'reports.undo.confirm' : 'reports.post.action')}
            </Button>
          </ActionRow>
        </div>
      </Modal>
    </SectionCard>
  );
};

export default ReportAccounts;
