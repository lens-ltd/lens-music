import { ActionRow } from '@/components/layout/PageFooter';
import Button from '@/components/inputs/Button';
import Select from '@/components/inputs/Select';
import TextArea from '@/components/inputs/TextArea';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useDecideVerificationRequestMutation } from '@/state/api/apiMutationSlice';
import { VerificationDecision } from '@/types/models/verification.types';
import { apiErrorMessage } from '@/utils/api-error';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { reasonKey } from './verification.helpers';

interface DecideVerificationProps {
  /** The decision being taken; the modal is closed when there is none. */
  decision?: VerificationDecision;
  onClose: () => void;
  onDecided: () => void;
  requestId: string;
  contributorName: string;
  reasons: string[];
}

/** Records a decision on a verification request: a reason from the list, and a note. */
const DecideVerification = ({
  decision,
  onClose,
  onDecided,
  requestId,
  contributorName,
  reasons,
}: DecideVerificationProps) => {
  const { t } = useI18n();
  const [reasonCode, setReasonCode] = useState('');
  const [note, setNote] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [decide, { isLoading }] = useDecideVerificationRequestMutation();

  useEffect(() => {
    setReasonCode('');
    setNote('');
    setShowErrors(false);
  }, [decision]);

  // The requester has to be told what is missing, and "Other" explains nothing by itself.
  const noteRequired = decision === 'NEEDS_INFO' || reasonCode === 'OTHER';
  const noteMissing = noteRequired && !note.trim();

  const submit = async () => {
    setShowErrors(true);
    if (!decision || !reasonCode || noteMissing) return;
    try {
      await decide({ id: requestId, decision, reasonCode, note: note.trim() || undefined }).unwrap();
      toast.success(t(`pages.verification.decide.done.${decision}`));
      onDecided();
      onClose();
    } catch (error) {
      toast.error(apiErrorMessage(error, t('pages.verification.decide.failed')));
    }
  };

  return (
    <Modal
      isOpen={Boolean(decision)}
      onClose={onClose}
      heading={decision ? t(`pages.verification.decide.title.${decision}`) : undefined}
    >
      <form
        noValidate
        className="flex w-full flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {decision && (
          <p className="type-body text-(--ink)">
            {t(`pages.verification.decide.body.${decision}`, { name: contributorName })}
          </p>
        )}
        <div className="flex flex-col gap-1">
          <Select
            label={t('pages.verification.decide.reason')}
            placeholder={t('pages.verification.decide.reasonPlaceholder')}
            required
            value={reasonCode}
            options={reasons.map((code) => ({ value: code, label: t(reasonKey(code)) }))}
            onChange={setReasonCode}
          />
          {showErrors && !reasonCode && (
            <p role="alert" className="type-caption text-(--danger)">
              {t('pages.verification.decide.reasonMissing')}
            </p>
          )}
        </div>
        <TextArea
          label={t(
            decision === 'NEEDS_INFO'
              ? 'pages.verification.decide.noteNeedsInfo'
              : 'pages.verification.decide.note',
          )}
          placeholder={t('pages.verification.decide.notePlaceholder')}
          required={noteRequired}
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          errorMessage={
            showErrors && noteMissing ? t('pages.verification.decide.noteMissing') : undefined
          }
        />
        <ActionRow>
          <Button
            type="button"
            disabled={isLoading}
            onClick={(event) => {
              event.preventDefault();
              onClose();
            }}
          >
            {t('pages.contributors.cancel')}
          </Button>
          <Button primary={decision !== 'REJECTED'} danger={decision === 'REJECTED'} submit isLoading={isLoading}>
            {decision ? t(`pages.verification.decide.confirm.${decision}`) : ''}
          </Button>
        </ActionRow>
      </form>
    </Modal>
  );
};

export default DecideVerification;
