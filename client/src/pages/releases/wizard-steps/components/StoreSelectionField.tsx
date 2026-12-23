import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/i18n/i18n';
import { Store } from '@/types/models/store.types';

/**
 * Where the release goes. On by default for every store, including ones
 * added later; turning that off lets the artist pick store by store.
 */
const StoreSelectionField = ({
  stores,
  autoAddNewStores,
  storeIds,
  fixedStoreIds = [],
  onChange,
}: {
  stores: Store[];
  autoAddNewStores: boolean;
  storeIds: string[];
  /** Stores that have the release already and cannot be turned off here. */
  fixedStoreIds?: string[];
  onChange: (next: { autoAddNewStores: boolean; storeIds: string[] }) => void;
}) => {
  const { t } = useI18n();
  const chosen = new Set(autoAddNewStores ? stores.map((store) => store.id) : storeIds);

  const toggle = (id: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    onChange({ autoAddNewStores: false, storeIds: Array.from(next) });
  };

  return (
    <div className="flex flex-col gap-1" data-field="stores">
      <label className="flex items-center justify-between gap-3 py-1.5">
        <span>
          <span className="block type-body text-(--ink)">{t('wizard.stores.all')}</span>
          <span className="block type-meta">{t('wizard.stores.allHint')}</span>
        </span>
        <Switch
          checked={autoAddNewStores}
          onCheckedChange={(on) =>
            onChange({
              autoAddNewStores: on,
              storeIds: stores.map((store) => store.id),
            })
          }
          aria-label={t('wizard.stores.all')}
        />
      </label>
      {fixedStoreIds.length > 0 && <p className="pb-2 type-meta">{t('releaseChange.stores')}</p>}
      <ul className="flex flex-col border-t border-(--line) pt-1">
        {stores.map((store) => (
          <li key={store.id}>
            <label className="flex items-center justify-between gap-3 py-1.5">
              <span className="type-body text-(--ink)">{store.name}</span>
              <Switch
                checked={chosen.has(store.id)}
                disabled={fixedStoreIds.includes(store.id)}
                onCheckedChange={(on) => toggle(store.id, on)}
                aria-label={store.name}
              />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default StoreSelectionField;
