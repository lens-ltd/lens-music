import { ActionRow } from '@/components/layout/PageFooter';
import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { LuCircleCheck } from 'react-icons/lu';
import CoverThumb from '@/components/layout/CoverThumb';
import SectionCard from '@/components/layout/SectionCard';
import { buttonVariants } from '@/components/ui/button';
import UserLayout from '@/containers/UserLayout';
import { useStartRelease } from '@/hooks/releases/useStartRelease';
import { useI18n } from '@/i18n/i18n';
import { useLazyGetReleaseQuery } from '@/state/api/apiQuerySlice';
import { isReleaseEditable, Release } from '@/types/models/release.types';
import { formatDate } from '@/utils/strings.helper';
import PreviewStoresSection from './wizard-steps/preview/PreviewStoresSection';

/**
 * Where a submission lands: what was sent, what happens next and in what
 * order, and where the release stands at each store.
 */
const ReleaseSubmittedPage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [getRelease, { isError }] = useLazyGetReleaseQuery();
  const [release, setRelease] = useState<Release>();
  const { startRelease, isStarting } = useStartRelease();

  useEffect(() => {
    if (!id) return;
    void getRelease({ id })
      .unwrap()
      .then((response) => setRelease(response?.data))
      .catch(() => undefined);
  }, [getRelease, id]);

  if (!id || isError) return <Navigate to="/releases" replace />;
  // Not submitted yet (a typed address, or it was sent back): go and finish it.
  if (release && isReleaseEditable(release.status)) {
    return <Navigate to={`/releases/${release.id}/wizard`} replace />;
  }

  const artist = release?.mainArtists?.map((item) => item.name).join(', ');
  const isChange = Boolean(release?.revisionOfId);
  const steps = (['review', 'delivery', 'live'] as const).filter((step) => !isChange || step !== 'live');

  return (
    <UserLayout
      variant="editor"
      breadcrumb={[
        { label: t('nav.releases'), to: '/releases' },
        { label: release?.title || t('wizard.newRelease'), to: `/releases/${id}` },
        { label: t('wizard.submitted.crumb') },
      ]}
    >
      <div className="min-h-[calc(100vh-var(--topbar))] bg-(--surface-sunken) px-4 py-8 sm:px-6">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4">
          {!release ? (
            <div className="h-48 animate-pulse rounded-md bg-(--surface)" aria-busy="true" />
          ) : (
            <>
              <header className="flex items-start gap-4">
                <CoverThumb url={release.coverArtUrl} className="size-20" />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 type-body text-(--success)">
                    <LuCircleCheck className="size-4" aria-hidden="true" />
                    {t('wizard.submitted.badge')}
                  </p>
                  <h1 className="mt-1 type-page-title text-(--ink) [overflow-wrap:anywhere]">
                    {t('wizard.submitted.title', { title: release.title })}
                  </h1>
                  <p className="mt-0.5 type-body text-(--muted)">
                    {[
                      artist,
                      release.digitalReleaseDate &&
                        t('wizard.submitted.date', {
                          date: formatDate(release.digitalReleaseDate, 'D MMM YYYY'),
                        }),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </header>

              <SectionCard title={t('wizard.submitted.next')}>
                <ol className="flex flex-col gap-4">
                  {steps.map((step, index) => (
                    <li key={step} className="flex gap-3">
                      <span
                        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--surface) type-meta text-(--ink)"
                        aria-hidden="true"
                      >
                        {index + 1}
                      </span>
                      <div>
                        <p className="type-body text-(--ink)">
                          {t(`wizard.submitted.${step}.title`)}
                        </p>
                        <p className="type-meta">
                          {t(
                            isChange && step === 'delivery'
                              ? 'releaseChange.submitted.delivery'
                              : `wizard.submitted.${step}.body`,
                          )}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </SectionCard>

              {!isChange && <PreviewStoresSection releaseId={release.id} showDeliveryStatus />}

              <ActionRow>
                <button
                  type="button"
                  disabled={isStarting}
                  onClick={() => void startRelease()}
                  className={buttonVariants({ variant: 'secondary' })}
                >
                  {t('wizard.submitted.another')}
                </button>
                <Link to={`/releases/${release.id}`} className={buttonVariants({ variant: 'primary' })}>
                  {t('wizard.submitted.view')}
                </Link>
              </ActionRow>
            </>
          )}
        </div>
      </div>
    </UserLayout>
  );
};

export default ReleaseSubmittedPage;
