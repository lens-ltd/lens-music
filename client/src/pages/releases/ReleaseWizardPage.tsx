import { useCallback, useEffect, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useFollowWorkspace } from '@/hooks/workspaces/useWorkspace';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';
import { useLazyGetReleaseQuery } from '@/state/api/apiQuerySlice';
import { isReleaseEditable, Release } from '@/types/models/release.types';
import WizardQueryError from './wizard-steps/components/WizardQueryError';
import ReleaseWizardShell from './wizard/ReleaseWizardShell';
import { focusFieldElement, ReleaseWizardProvider } from './wizard/wizard.context';
import { isWizardStep, WizardStep } from './wizard/wizard.helpers';

/**
 * The release wizard: Music, Details, Review. The step lives in the URL, so
 * reloading or sharing the address returns to the same place.
 */
const ReleaseWizardPage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [getRelease, { isFetching, isError, error }] = useLazyGetReleaseQuery();
  const [release, setRelease] = useState<Release>();
  const [sheetOpen, setSheetOpen] = useState(false);

  const requested = searchParams.get('step');
  const step: WizardStep = isWizardStep(requested) ? requested : 'music';

  const load = useCallback(() => {
    if (!id) return;
    void getRelease({ id })
      .unwrap()
      .then((response) => setRelease(response?.data))
      .catch(() => undefined);
  }, [getRelease, id]);

  useEffect(() => {
    setRelease(undefined);
    load();
  }, [load]);

  const goToStep = useCallback(
    (next: WizardStep) => setSearchParams({ step: next }),
    [setSearchParams],
  );

  const openSetup = useCallback(() => {
    setSheetOpen(true);
    requestAnimationFrame(() => focusFieldElement('stores'));
  }, []);

  const current = release?.id === id ? release : undefined;
  useFollowWorkspace(current?.workspaceId);

  if (!current) {
    return (
      <UserLayout
        variant="editor"
        breadcrumb={[
          { label: t('nav.releases'), to: '/releases' },
          { label: t('wizard.newRelease') },
        ]}
      >
        <div className="min-h-[calc(100vh-var(--topbar))] bg-(--surface-sunken) px-4 py-6 sm:px-6">
          <div className="mx-auto w-full max-w-[1280px]">
            {isError && !isFetching ? (
              <WizardQueryError
                title={t('wizard.loadFailed')}
                error={error}
                onRetry={load}
                isRetrying={isFetching}
              />
            ) : (
              <div className="flex flex-col gap-4" aria-busy="true" aria-label={t('wizard.loading')}>
                <div className="h-32 animate-pulse rounded-md bg-(--surface)" />
                <div className="h-48 animate-pulse rounded-md bg-(--surface)" />
              </div>
            )}
          </div>
        </div>
      </UserLayout>
    );
  }

  // Once submitted, a release is read on its own page (FIX-2).
  if (!isReleaseEditable(current.status)) {
    return <Navigate to={`/releases/${current.id}`} replace />;
  }

  return (
    <ReleaseWizardProvider
      release={current}
      setRelease={setRelease}
      step={step}
      goToStep={goToStep}
      openSetup={openSetup}
    >
      <ReleaseWizardShell sheetOpen={sheetOpen} setSheetOpen={setSheetOpen} />
    </ReleaseWizardProvider>
  );
};

export default ReleaseWizardPage;
