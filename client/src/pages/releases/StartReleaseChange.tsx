import Button from '@/components/inputs/Button';
import { ActionRow } from '@/components/layout/PageFooter';
import Modal from '@/components/modals/Modal';
import { buttonVariants } from '@/components/ui/button';
import { useI18n } from '@/i18n/i18n';
import { useStartReleaseChangeMutation } from '@/state/api/apiMutationSlice';
import { isReleaseEditable, Release } from '@/types/models/release.types';
import { apiErrorMessage } from '@/utils/api-error';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

/** Opens a draft of changes to a release that stores have, or leads to the open one (LIFE-5). */
const StartReleaseChange = ({ release }: { release: Release }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [start, { isLoading }] = useStartReleaseChangeMutation();
  const change = release.openRevision;

  if (change) {
    const editable = isReleaseEditable(change.status);
    return (
      <Link
        to={`/releases/${change.id}${editable ? '/wizard' : ''}`}
        className={buttonVariants({ variant: editable ? 'primary' : 'secondary', size: 'sm' })}
      >
        {t(editable ? 'releaseChange.continue' : 'releaseChange.view')}
      </Link>
    );
  }

  const begin = async () => {
    try {
      const { data } = await start(release.id).unwrap();
      navigate(`/releases/${data.id}/wizard?step=details`);
    } catch (error) {
      toast.error(apiErrorMessage(error, t('releaseChange.start.error')));
    }
  };

  return (
    <>
      <Button size="sm" onClick={() => setIsOpen(true)}>
        {t('releaseChange.start.open')}
      </Button>
      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        heading={t('releaseChange.start.heading', { title: release.title })}
      >
        <div className="flex w-full flex-col gap-4">
          <p className="type-body text-(--muted)">{t('releaseChange.start.body')}</p>
          <p className="type-body text-(--muted)">{t('releaseChange.start.fixed')}</p>
          <ActionRow>
            <Button onClick={() => setIsOpen(false)}>{t('common.cancel')}</Button>
            <Button primary isLoading={isLoading} onClick={() => void begin()}>
              {t('releaseChange.start.action')}
            </Button>
          </ActionRow>
        </div>
      </Modal>
    </>
  );
};

export default StartReleaseChange;
