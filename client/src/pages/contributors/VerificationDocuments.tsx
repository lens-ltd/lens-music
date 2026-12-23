import Button from '@/components/inputs/Button';
import { formatBytes } from '@/hooks/delivery/delivery.helpers';
import { useI18n } from '@/i18n/i18n';
import { useRef } from 'react';
import { LuPaperclip, LuX } from 'react-icons/lu';
import { DOCUMENT_TYPES, MAX_DOCUMENTS, documentProblem } from './verification.helpers';

interface VerificationDocumentsProps {
  files: File[];
  onChange: (files: File[]) => void;
}

/** Chooses the documents that go with a verification request. */
const VerificationDocuments = ({ files, onChange }: VerificationDocumentsProps) => {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 type-label text-(--ink)">{t('pages.verification.request.documents')}</legend>
      <p className="type-caption text-(--muted)">{t('pages.verification.request.documentsHelp')}</p>
      {files.length > 0 && (
        <ul className="flex flex-col divide-y divide-(--line) rounded-md border border-(--line)">
          {files.map((file, index) => {
            const problem = documentProblem(file);
            return (
              <li key={`${file.name}-${index}`} className="flex items-center gap-3 py-1 pr-1 pl-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate type-body text-(--ink)">{file.name}</span>
                  {problem && (
                    <span role="alert" className="block type-caption text-(--danger)">
                      {t(problem)}
                    </span>
                  )}
                </span>
                <span className="shrink-0 type-caption text-(--muted)">{formatBytes(file.size)}</span>
                <Button
                  type="button"
                  styled={false}
                  icon={LuX}
                  aria-label={t('pages.verification.request.removeDocument', { name: file.name })}
                  onClick={(event) => {
                    event.preventDefault();
                    onChange(files.filter((_, i) => i !== index));
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={DOCUMENT_TYPES.join(',')}
        aria-label={t('pages.verification.request.addDocument')}
        onChange={(event) => {
          onChange([...files, ...Array.from(event.target.files ?? [])].slice(0, MAX_DOCUMENTS));
          // So the same file can be chosen again after it was removed.
          event.target.value = '';
        }}
      />
      {files.length < MAX_DOCUMENTS && (
        <Button
          type="button"
          icon={LuPaperclip}
          className="self-start"
          onClick={(event) => {
            event.preventDefault();
            input.current?.click();
          }}
        >
          {t('pages.verification.request.addDocument')}
        </Button>
      )}
    </fieldset>
  );
};

export default VerificationDocuments;
