import { useMemo, useState } from 'react';
import { LuChevronDown } from 'react-icons/lu';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  CONTINENT_ORDER,
  COUNTRIES_BY_CONTINENT,
} from '@/constants/continents.constants';
import { useI18n } from '@/i18n/i18n';
import { cn } from '@/lib/utils';
import { ReleaseTerritoryMode } from '@/types/models/release.types';

const MODES = [
  ReleaseTerritoryMode.WORLDWIDE,
  ReleaseTerritoryMode.INCLUDE,
  ReleaseTerritoryMode.EXCLUDE,
] as const;

/**
 * Where the release is available: worldwide, only in some countries, or
 * everywhere except some. Countries are grouped by continent, and a
 * continent can be ticked whole.
 */
const TerritoryScopeField = ({
  mode,
  territories,
  onChange,
}: {
  mode: ReleaseTerritoryMode;
  territories: string[];
  onChange: (next: { territoryMode: ReleaseTerritoryMode; territories: string[] }) => void;
}) => {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const selected = useMemo(() => new Set(territories), [territories]);
  const query = search.trim().toLowerCase();

  const setCountries = (codes: string[], on: boolean) => {
    const next = new Set(selected);
    for (const code of codes) {
      if (on) next.add(code);
      else next.delete(code);
    }
    onChange({ territoryMode: mode, territories: Array.from(next).sort() });
  };

  return (
    <div className="flex flex-col gap-3" data-field="territories">
      <div role="radiogroup" aria-label={t('wizard.territories.label')} className="flex flex-col gap-1.5">
        {MODES.map((value) => (
          <label key={value} className="flex cursor-pointer items-center gap-2 type-body text-(--ink)">
            <input
              type="radio"
              name="territory-mode"
              className="size-4 accent-(--signal)"
              checked={mode === value}
              onChange={() => onChange({ territoryMode: value, territories })}
            />
            {t(`wizard.territories.mode.${value}`)}
          </label>
        ))}
      </div>

      {mode !== ReleaseTerritoryMode.WORLDWIDE && (
        <>
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('wizard.territories.search')}
            aria-label={t('wizard.territories.search')}
          />
          <p className="type-meta" aria-live="polite">
            {t('wizard.territories.count', { count: selected.size })}
          </p>
          <ul className="flex flex-col">
            {CONTINENT_ORDER.map((continent) => {
              const all = COUNTRIES_BY_CONTINENT[continent];
              const shown = query
                ? all.filter(
                    (country) =>
                      country.name.toLowerCase().includes(query) ||
                      country.code.toLowerCase() === query,
                  )
                : all;
              if (shown.length === 0) return null;
              const ticked = all.filter((country) => selected.has(country.code)).length;
              const expanded = Boolean(query) || open === continent;
              return (
                <li key={continent} className="border-t border-(--line) py-1.5 first:border-t-0">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      checked={ticked === all.length ? true : ticked > 0 ? 'indeterminate' : false}
                      onCheckedChange={(on) =>
                        setCountries(all.map((country) => country.code), on === true)
                      }
                      aria-label={t('wizard.territories.selectAll', {
                        continent: t(`wizard.continent.${continent}`),
                      })}
                    />
                    <button
                      type="button"
                      onClick={() => setOpen(expanded ? null : continent)}
                      aria-expanded={expanded}
                      className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 type-body text-(--ink)"
                    >
                      <span>{t(`wizard.continent.${continent}`)}</span>
                      <span className="flex items-center gap-1 type-meta">
                        {ticked}/{all.length}
                        <LuChevronDown
                          className={cn('size-3.5 transition-transform', expanded && 'rotate-180')}
                          aria-hidden="true"
                        />
                      </span>
                    </button>
                  </div>
                  {expanded && (
                    <ul className="mt-1.5 grid grid-cols-1 gap-x-3 gap-y-1.5 pl-6 sm:grid-cols-2 lg:grid-cols-1">
                      {shown.map((country) => (
                        <li key={country.code}>
                          <label className="flex cursor-pointer items-center gap-2 type-body text-(--ink)">
                            <Checkbox
                              checked={selected.has(country.code)}
                              onCheckedChange={(on) => setCountries([country.code], on === true)}
                            />
                            <span className="truncate">{country.name}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
};

export default TerritoryScopeField;
