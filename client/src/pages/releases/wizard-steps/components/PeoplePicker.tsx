import { ActionRow } from '@/components/layout/PageFooter';
import { FormEvent, useEffect, useState } from 'react';
import { LuX } from 'react-icons/lu';
import Combobox from '@/components/inputs/Combobox';
import Modal from '@/components/modals/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/i18n/i18n';
import { useCreateContributorMutation } from '@/state/api/apiMutationSlice';
import { useLazyFetchContributorsQuery } from '@/state/api/apiQuerySlice';
import type { Contributor } from '@/types/models/contributor.types';
import { getApiErrorMessage } from '@/utils/errors.helper';

export interface Person {
  id: string;
  name: string;
  /** Belongs to another workspace. */
  isForeign?: boolean;
}

const NEW_PERSON = '__new__';
const MIN_SEARCH_CHARS = 2;
const SEARCH_DELAY_MS = 250;

/**
 * Picks people from the account's contributors: the chosen ones as chips,
 * a search to add another, and “New person” for someone not listed yet. The
 * search also finds verified people of other workspaces, by name.
 */
const PeoplePicker = ({
  people,
  selected,
  onAdd,
  onRemove,
  onCreated,
  ariaLabel,
  placeholder,
  disabled,
}: {
  people: Person[];
  selected: Person[];
  onAdd: (person: Person) => void;
  onRemove: (person: Person) => void;
  /** Someone made or found here; the caller adds them to its list. */
  onCreated: (person: Person) => void;
  ariaLabel: string;
  placeholder: string;
  disabled?: boolean;
}) => {
  const { t } = useI18n();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [createContributor, { isLoading }] = useCreateContributorMutation();

  const [search, setSearch] = useState('');
  const [found, setFound] = useState<Person[]>([]);
  const [fetchContributors] = useLazyFetchContributorsQuery();

  const query = search.trim().toLowerCase();
  useEffect(() => {
    if (query.length < MIN_SEARCH_CHARS) {
      setFound([]);
      return;
    }
    let isCurrent = true;
    const timer = window.setTimeout(() => {
      void fetchContributors({ page: 0, size: 20, searchKey: query, includeShared: true })
        .unwrap()
        .then((response) => {
          if (!isCurrent) return;
          setFound(
            (response?.data?.rows ?? []).map((row: Contributor) => ({
              id: row.id,
              name: row.displayName || row.name || '',
              isForeign: row.isForeign,
            })),
          );
        })
        .catch(() => undefined);
    }, SEARCH_DELAY_MS);
    return () => {
      isCurrent = false;
      window.clearTimeout(timer);
    };
  }, [fetchContributors, query]);

  const chosen = new Set(selected.map((person) => person.id));
  const listed = new Set(people.map((person) => person.id));
  const candidates = [
    ...people.filter((person) => person.name.toLowerCase().includes(query)),
    ...found.filter((person) => !listed.has(person.id)),
  ];
  const options = [
    ...candidates
      .filter((person) => !chosen.has(person.id))
      .map((person) => ({
        label: person.name,
        value: person.id,
        hint: person.isForeign ? t('wizard.people.elsewhere') : undefined,
      })),
    { label: t('wizard.people.new'), value: NEW_PERSON },
  ];

  const create = async (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const trimmed = name.trim();
    if (!trimmed) return;
    setError(null);
    try {
      const response = await createContributor({
        name: trimmed,
        displayName: trimmed,
      }).unwrap();
      const person = { id: response.data.id as string, name: trimmed };
      onCreated(person);
      onAdd(person);
      setCreating(false);
      setName('');
    } catch (failure) {
      setError(getApiErrorMessage(failure, t('wizard.people.createFailed')));
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {selected.map((person) => (
            <li
              key={person.id}
              className="flex h-(--control-sm) items-center gap-1 rounded-md bg-(--surface) pr-1 pl-2.5 type-body text-(--ink)"
            >
              {person.name}
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRemove(person)}
                aria-label={t('wizard.people.remove', { name: person.name })}
                className="flex size-5 cursor-pointer items-center justify-center rounded-sm text-(--muted) hover:bg-(--surface-hover) hover:text-(--ink)"
              >
                <LuX className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Combobox
        ariaLabel={ariaLabel}
        placeholder={placeholder}
        searchPlaceholder={t('wizard.people.search')}
        emptyText={t('wizard.people.empty')}
        options={options}
        value=""
        disabled={disabled}
        onSearchChange={setSearch}
        onChange={(value) => {
          if (!value) return;
          if (value === NEW_PERSON) {
            setCreating(true);
            return;
          }
          const person = candidates.find((item) => item.id === value);
          if (!person) return;
          if (!listed.has(person.id)) onCreated(person);
          onAdd(person);
        }}
      />
      <Modal isOpen={creating} onClose={() => setCreating(false)} heading={t('wizard.people.newTitle')}>
        <form onSubmit={create} className="flex flex-col gap-4">
          <div>
            <label htmlFor="new-person-name" className="field-label">
              {t('wizard.people.name')}
            </label>
            <Input
              id="new-person-name"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-describedby="new-person-hint"
            />
            <p id="new-person-hint" className="field-help">
              {t('wizard.people.nameHint')}
            </p>
            {error && (
              <p className="field-help text-(--danger)" role="alert">
                {error}
              </p>
            )}
          </div>
          <ActionRow>
            <Button type="button" variant="secondary" onClick={() => setCreating(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isLoading || !name.trim()}>
              {t('wizard.people.add')}
            </Button>
          </ActionRow>
        </form>
      </Modal>
    </div>
  );
};

export default PeoplePicker;
