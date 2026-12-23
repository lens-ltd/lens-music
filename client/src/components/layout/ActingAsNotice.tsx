import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useI18n } from '@/i18n/i18n';
import { setActingAs } from '@/state/features/workspaceSlice';
import { useAppDispatch } from '@/state/hooks';

/** Says that a page shows one artist only, and how to see all of them again. */
const ActingAsNotice = () => {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const { actingAs } = useWorkspace();
  if (!actingAs) return null;
  return (
    <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 type-body text-(--muted)" role="status">
      {t('workspaces.showingOnly', { name: actingAs.name })}
      <button
        type="button"
        className="cursor-pointer text-(--signal) underline-offset-4 hover:underline"
        onClick={() => dispatch(setActingAs(undefined))}
      >
        {t('workspaces.showAll')}
      </button>
    </p>
  );
};

export default ActingAsNotice;
