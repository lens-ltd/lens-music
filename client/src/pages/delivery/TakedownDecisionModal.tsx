import { ActionRow } from '@/components/layout/PageFooter';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import {
  useApproveTakedownMutation,
  useDeclineTakedownMutation,
} from '@/state/api/apiMutationSlice';
import { apiErrorMessage } from '@/utils/api-error';

export interface TakedownDecision {
  releaseId: string;
  title: string;
  reason: string | null;
  decision: 'approve' | 'decline';
}

interface TakedownDecisionModalProps {
  request: TakedownDecision | null;
  onClose: () => void;
  onDone: () => void;
}

/** Confirms a takedown decision and names the release it applies to. */
const TakedownDecisionModal = ({ request, onClose, onDone }: TakedownDecisionModalProps) => {
  const { t } = useI18n();
  const [approveTakedown, approving] = useApproveTakedownMutation();
  const [declineTakedown, declining] = useDeclineTakedownMutation();
  const approve = request?.decision === 'approve';

  const confirm = async () => {
    if (!request) return;
    try {
      await (approve ? approveTakedown : declineTakedown)({
        releaseId: request.releaseId,
      }).unwrap();
      toast.success(t(approve ? 'takedown.approve.done' : 'takedown.decline.done'));
      onDone();
      onClose();
    } catch (error) {
      toast.error(apiErrorMessage(error, t('takedown.decision.error')));
    }
  };

  return (
    <Modal
      isOpen={Boolean(request)}
      onClose={onClose}
      heading={t(approve ? 'takedown.approve.heading' : 'takedown.decline.heading', {
        title: request?.title ?? '',
      })}
    >
      <article className="flex w-full flex-col gap-4">
        <p className="type-body text-(--muted)">
          {t(approve ? 'takedown.approve.body' : 'takedown.decline.body')}
        </p>
        {request?.reason && (
          <p className="rounded-md bg-(--surface) px-3 py-2 type-body text-(--ink) [overflow-wrap:anywhere]">
            {request.reason}
          </p>
        )}
        <ActionRow>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            primary={!approve}
            danger={approve}
            isLoading={approving.isLoading || declining.isLoading}
            onClick={() => void confirm()}
          >
            {t(approve ? 'takedown.approve.action' : 'takedown.decline.action')}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default TakedownDecisionModal;
