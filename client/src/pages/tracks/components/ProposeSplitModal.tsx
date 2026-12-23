import { FormEvent, useEffect, useState } from 'react';
import { LuPlus, LuTrash2 } from 'react-icons/lu';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Input from '@/components/inputs/Input';
import { ActionRow } from '@/components/layout/PageFooter';
import Modal from '@/components/modals/Modal';
import { iconButtonDangerClassName } from '@/constants/input.constants';
import { useI18n } from '@/i18n/i18n';
import { useProposeSplitMutation } from '@/state/api/apiMutationSlice';
import { SplitSheet } from '@/types/models/split.types';
import { apiErrorMessage } from '@/utils/api-error';
import { formatBasisPoints, parsePercent } from '@/utils/percent';
import { isDeletedAddress, payeeName } from '@/utils/deletedAccount';
import { formatDate } from '@/utils/strings.helper';

interface Person {
  email: string;
  percent: string;
}
const NOBODY: Person = { email: '', percent: '' };
const FULL = 10_000;

/** Who gets what. The workspace keeps what is left, so the shares always add up to 100%. */
const ProposeSplitModal = ({
  trackId,
  current,
  isOpen,
  onClose,
}: {
  trackId: string;
  current?: SplitSheet;
  isOpen: boolean;
  onClose: () => void;
}) => {
  const { t, language } = useI18n();
  const [people, setPeople] = useState<Person[]>([NOBODY]);
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [error, setError] = useState<string>();
  const [propose, { isLoading }] = useProposeSplitMutation();

  useEffect(() => {
    if (!isOpen) return;
    const shared = (current?.shares ?? []).filter(
      ({ email, basisPoints }) => email && basisPoints > 0,
    );
    setPeople(
      shared.length
        ? shared.map(({ email, basisPoints }) => ({
            email: email ?? '',
            percent: String(basisPoints / 100),
          }))
        : [NOBODY],
    );
    setEffectiveFrom(formatDate(new Date(), 'YYYY-MM-DD'));
    setError(undefined);
  }, [isOpen, current]);

  const change = (index: number, part: Partial<Person>) => {
    setPeople((list) => list.map((person, at) => (at === index ? { ...person, ...part } : person)));
    setError(undefined);
  };
  const given = people.reduce((sum, { percent }) => sum + (parsePercent(percent) ?? 0), 0);
  const kept = FULL - given;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const shares = people
      .filter(({ email, percent }) => email.trim() || percent.trim())
      .map(({ email, percent }) => ({
        email: email.trim(),
        basisPoints: parsePercent(percent) ?? 0,
      }));
    if (shares.some(({ email, basisPoints }) => !email.includes('@') || !basisPoints)) {
      setError(t('splits.form.incomplete'));
      return;
    }
    if (kept < 0) {
      setError(t('splits.form.tooMuch'));
      return;
    }
    try {
      await propose({
        trackId,
        body: { effectiveFrom, ownerBasisPoints: kept, shares },
      }).unwrap();
      toast.success(t('splits.form.sent'));
      onClose();
    } catch (failure) {
      setError(apiErrorMessage(failure, t('splits.form.error')));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} heading={t('splits.form.heading')}>
      <form className="flex w-full flex-col gap-4" onSubmit={save} noValidate>
        <p className="type-body text-(--muted)">{t('splits.form.hint')}</p>
        <Input
          type="date"
          label={t('splits.form.from')}
          required
          value={effectiveFrom}
          onChange={(event) => setEffectiveFrom(formatDate(event.target.value, 'YYYY-MM-DD'))}
        />
        <ul className="flex flex-col gap-3">
          {people.map((person, index) => (
            <li key={index} className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-end gap-2">
              {isDeletedAddress(person.email) ? (
                <p className="flex h-10 items-center truncate type-body text-(--ink)">
                  {payeeName(person.email, t)}
                </p>
              ) : (
                <Input
                  type="email"
                  label={t('splits.form.email')}
                  required
                  value={person.email}
                  onChange={(event) => change(index, { email: event.target.value })}
                />
              )}
              <Input
                label={t('splits.form.percent')}
                required
                value={person.percent}
                onChange={(event) => change(index, { percent: event.target.value })}
              />
              <button
                type="button"
                aria-label={t('splits.form.remove', {
                  name: person.email ? payeeName(person.email, t) : String(index + 1),
                })}
                className={iconButtonDangerClassName}
                onClick={() => setPeople((list) => list.filter((_, at) => at !== index))}
              >
                <LuTrash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-4">
          <Button
            icon={LuPlus}
            disabled={people.length >= 20}
            onClick={(event) => {
              event.preventDefault();
              setPeople((list) => [...list, NOBODY]);
            }}
          >
            {t('splits.form.add')}
          </Button>
          <p className="type-body text-(--ink)" aria-live="polite">
            {t('splits.form.kept', {
              percent: formatBasisPoints(Math.max(kept, 0), language),
            })}
          </p>
        </div>
        {error && (
          <p role="alert" className="type-caption text-(--danger)">
            {error}
          </p>
        )}
        <ActionRow>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button primary submit isLoading={isLoading}>
            {t('splits.form.send')}
          </Button>
        </ActionRow>
      </form>
    </Modal>
  );
};

export default ProposeSplitModal;
