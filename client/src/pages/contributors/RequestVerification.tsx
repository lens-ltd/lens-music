import { ActionRow } from '@/components/layout/PageFooter';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import TextArea from '@/components/inputs/TextArea';
import Modal from '@/components/modals/Modal';
import { useI18n } from '@/i18n/i18n';
import { useRequestContributorVerificationMutation } from '@/state/api/apiMutationSlice';
import { apiErrorMessage } from '@/utils/api-error';
import { useEffect, useState } from 'react';
import { LuPlus, LuX } from 'react-icons/lu';
import { toast } from 'sonner';
import { completeWebAddress, isHttpUrl } from '@/utils/webAddress.helper';
import VerificationDocuments from './VerificationDocuments';
import { cleanLinks, documentProblem } from './verification.helpers';

const MAX_LINKS = 10;

interface RequestVerificationProps {
  isOpen: boolean;
  onClose: () => void;
  onRequested: () => void;
  contributorId?: string;
  contributorName: string;
  /** The profile links already on the contributor, offered as a starting point. */
  defaultLinks: string[];
  /** What the reviewer asked for last time, when this ask answers a sent-back one. */
  reviewerNote?: string | null;
}

/** Asks for a contributor to be verified, with the evidence a reviewer will check. */
const RequestVerification = ({
  isOpen,
  onClose,
  onRequested,
  contributorId,
  contributorName,
  defaultLinks,
  reviewerNote,
}: RequestVerificationProps) => {
  const { t } = useI18n();
  const [links, setLinks] = useState<string[]>(['']);
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [requestVerification, { isLoading }] = useRequestContributorVerificationMutation();

  useEffect(() => {
    if (!isOpen) return;
    setLinks(defaultLinks.length > 0 ? defaultLinks.slice(0, MAX_LINKS) : ['']);
    setFiles([]);
    setNote('');
    setShowErrors(false);
    // Reset only when the modal opens, not while the user types.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const cleaned = cleanLinks(links);
  const invalid = cleaned.filter((link) => !isHttpUrl(link));
  const hasEvidence = cleaned.length > 0 || files.length > 0 || note.trim().length > 0;

  const submit = async () => {
    setShowErrors(true);
    if (!contributorId || !hasEvidence || invalid.length > 0 || files.some(documentProblem)) return;
    try {
      await requestVerification({
        id: contributorId,
        links: cleaned,
        note: note.trim() || undefined,
        files,
      }).unwrap();
      toast.success(t('pages.contributors.toast.verificationRequested'));
      onRequested();
      onClose();
    } catch (error) {
      toast.error(apiErrorMessage(error, t('pages.contributors.toast.verificationFailed')));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} heading={t('pages.verification.request.title')}>
      <form
        noValidate
        className="flex w-full flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <p className="type-body text-(--ink)">
          {t('pages.verification.request.body', { name: contributorName })}
        </p>
        {reviewerNote && (
          <p className="rounded-md border border-(--line) bg-(--surface) px-3 py-2 type-body text-(--ink) [overflow-wrap:anywhere]">
            <span className="block type-label text-(--muted)">
              {t('pages.verification.request.reviewerAsked')}
            </span>
            {reviewerNote}
          </p>
        )}
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-1 type-label text-(--ink)">
            {t('pages.verification.request.links')}
          </legend>
          <p className="type-caption text-(--muted)">{t('pages.verification.request.linksHelp')}</p>
          {links.map((link, index) => (
            <div key={index} className="flex items-start gap-2">
              <Input
                className="flex-1"
                type="url"
                placeholder="https://"
                value={link}
                onChange={(event) =>
                  setLinks((current) =>
                    current.map((value, i) => (i === index ? event.target.value : value)),
                  )
                }
                errorMessage={
                  showErrors && link.trim() && !isHttpUrl(completeWebAddress(link))
                    ? t('pages.verification.request.linkInvalid')
                    : undefined
                }
              />
              {links.length > 1 && (
                <Button
                  type="button"
                  icon={LuX}
                  aria-label={t('pages.verification.request.removeLink')}
                  onClick={(event) => {
                    event.preventDefault();
                    setLinks((current) => current.filter((_, i) => i !== index));
                  }}
                />
              )}
            </div>
          ))}
          {links.length < MAX_LINKS && (
            <Button
              type="button"
              icon={LuPlus}
              className="self-start"
              onClick={(event) => {
                event.preventDefault();
                setLinks((current) => [...current, '']);
              }}
            >
              {t('pages.verification.request.addLink')}
            </Button>
          )}
        </fieldset>
        <VerificationDocuments files={files} onChange={setFiles} />
        <TextArea
          label={t('pages.verification.request.note')}
          placeholder={t('pages.verification.request.notePlaceholder')}
          value={note}
          rows={3}
          onChange={(event) => setNote(event.target.value)}
        />
        {showErrors && !hasEvidence && (
          <p role="alert" className="type-caption text-(--danger)">
            {t('pages.verification.request.needEvidence')}
          </p>
        )}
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
          <Button primary submit isLoading={isLoading}>
            {t('pages.verification.request.submit')}
          </Button>
        </ActionRow>
      </form>
    </Modal>
  );
};

export default RequestVerification;
