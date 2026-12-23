import { useMemo, useState } from 'react';
import { LuTrash2 } from 'react-icons/lu';
import { toast } from 'sonner';
import Button from '@/components/inputs/Button';
import Combobox from '@/components/inputs/Combobox';
import Input from '@/components/inputs/Input';
import { ActionRow } from '@/components/layout/PageFooter';
import { COUNTRIES_LIST } from '@/constants/countries.constants';
import { iconButtonDangerClassName } from '@/constants/input.constants';
import { useReleaseTerritoryOverrides } from '@/hooks/releases/territoryOverrides.hooks';
import { useI18n } from '@/i18n/i18n';
import { ReleaseTerritoryMode } from '@/types/models/release.types';
import { getApiErrorMessage } from '@/utils/errors.helper';
import { EMPTY_TERRITORY_DETAIL, isTerritoryInScope } from '@/utils/territoryDetails.helper';
import WizardQueryError from './WizardQueryError';

const getCountryName = (code: string) =>
  COUNTRIES_LIST.find((country) => country.code === code)?.name || code;

const FIELDS = ['title', 'displayArtistName', 'labelName'] as const;

/**
 * Another title, artist name or label name for some countries. Each field
 * saves when it is left; a country is taken off with Done, so a slip can
 * still be undone by closing the dialog.
 */
const ReleaseTerritoryDetailsSection = ({
  releaseId,
  mode,
  territories,
  onDone,
}: {
  releaseId: string;
  mode: ReleaseTerritoryMode;
  territories: string[];
  onDone: () => void;
}) => {
  const { t } = useI18n();
  const [isRemoving, setIsRemoving] = useState(false);
  // The countries it is sold in; empty means everywhere.
  const selectedTerritories = useMemo(() => {
    if (mode === ReleaseTerritoryMode.INCLUDE) return territories;
    if (mode === ReleaseTerritoryMode.EXCLUDE) {
      return COUNTRIES_LIST.map(({ code }) => code).filter((code) => !territories.includes(code));
    }
    return [];
  }, [mode, territories]);
  const {
    forms,
    overrideTerritories,
    pendingRemovals,
    isFetching,
    isError,
    error,
    refetch,
    addOverride,
    removeOverride,
    updateField,
    persistOverride,
    removePendingOverrides,
  } = useReleaseTerritoryOverrides({ releaseId, selectedTerritories });

  const countryOptions = useMemo(
    () =>
      COUNTRIES_LIST.filter(
        (country) =>
          isTerritoryInScope(country.code, selectedTerritories) &&
          !overrideTerritories.includes(country.code),
      ).map((country) => ({ label: country.name, value: country.code })),
    [overrideTerritories, selectedTerritories],
  );

  const finish = async () => {
    setIsRemoving(true);
    try {
      await removePendingOverrides();
      onDone();
    } catch (failure) {
      toast.error(getApiErrorMessage(failure, t('wizard.titles.removeFailed')));
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-4">
      <p className="type-body text-(--muted)">{t('wizard.titles.description')}</p>
      {isError ? (
        <WizardQueryError
          title={t('wizard.titles.loadFailed')}
          error={error}
          onRetry={refetch}
          isRetrying={isFetching}
        />
      ) : (
        overrideTerritories.length > 0 && (
          <ul className="divide-y divide-(--line) border-y border-(--line)">
            {overrideTerritories.map((territory) => {
              const detail = forms[territory] || EMPTY_TERRITORY_DETAIL;
              const country = getCountryName(territory);
              return (
                <li key={territory} className="py-4">
                  <header className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="type-card-title text-(--ink)">{country}</h3>
                    <button
                      type="button"
                      aria-label={t('wizard.titles.remove', { country })}
                      className={iconButtonDangerClassName}
                      onClick={() => removeOverride(territory)}
                    >
                      <LuTrash2 className="size-4" aria-hidden="true" />
                    </button>
                  </header>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {FIELDS.map((field) => (
                      <Input
                        key={field}
                        label={t(`wizard.titles.${field}`)}
                        value={detail[field]}
                        onChange={(event) => updateField(territory, field, event.target.value)}
                        onBlur={() => void persistOverride(territory)}
                        placeholder={t('wizard.titles.same')}
                      />
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )
      )}

      {pendingRemovals.length > 0 && (
        <p className="type-meta" role="status">
          {t('wizard.titles.pending', {
            countries: pendingRemovals.map(({ territory }) => getCountryName(territory)).join(', '),
          })}
        </p>
      )}

      <Combobox
        required
        label={t('wizard.titles.add')}
        placeholder={t('wizard.titles.choose')}
        options={countryOptions}
        value=""
        onChange={(code) => {
          if (code) addOverride(code);
        }}
      />
      <ActionRow>
        <Button primary isLoading={isRemoving} onClick={() => void finish()}>
          {t('wizard.setup.done')}
        </Button>
      </ActionRow>
    </div>
  );
};

export default ReleaseTerritoryDetailsSection;
