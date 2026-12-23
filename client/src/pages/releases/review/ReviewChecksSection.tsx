import SectionCard from '@/components/layout/SectionCard';
import { useI18n } from '@/i18n/i18n';
import { useGetReleaseReadinessQuery } from '@/state/api/apiQuerySlice';
import type { ReviewPerson } from '@/types/models/releaseReview.types';
import { ReadinessIssue } from '@/types/models/release.types';

/** What the automatic checks say about the release as it is now. */
const ReviewChecksSection = ({
  releaseId,
  artistsFromElsewhere = [],
}: {
  releaseId: string;
  /** Primary artists of another workspace than the release's. */
  artistsFromElsewhere?: ReviewPerson[];
}) => {
  const { t } = useI18n();
  const { data, isLoading, isError } = useGetReleaseReadinessQuery(
    { id: releaseId },
    { refetchOnMountOrArgChange: true },
  );
  const issues: ReadinessIssue[] = data?.data?.issues ?? [];
  const groups = [
    { key: 'errors', items: issues.filter((issue) => issue.severity === 'error') },
    { key: 'warnings', items: issues.filter((issue) => issue.severity === 'warning') },
  ].filter((group) => group.items.length > 0);

  return (
    <SectionCard title={t('pages.review.checks.title')} description={t('pages.review.checks.description')}>
      {artistsFromElsewhere.length > 0 && (
        <p className="mb-3 type-body text-(--ink)">
          {t('pages.review.checks.elsewhere', {
            names: artistsFromElsewhere.map((artist) => artist.name).join(', '),
          })}
        </p>
      )}
      {isLoading ? (
        <p className="type-body text-(--muted)">{t('pages.review.delivery.loading')}</p>
      ) : isError ? (
        <p className="type-body text-(--muted)">{t('pages.review.delivery.error')}</p>
      ) : groups.length === 0 ? (
        <p className="type-body text-(--ink)">{t('pages.review.checks.passed')}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((group) => (
            <div key={group.key}>
              <h3 className="type-label text-(--muted)">{t(`pages.review.checks.${group.key}`)}</h3>
              <ul className="mt-1.5 flex list-disc flex-col gap-1.5 pl-5">
                {group.items.map((issue) => (
                  <li
                    key={`${issue.code}:${issue.field}`}
                    className="type-body text-(--ink) [overflow-wrap:anywhere]"
                  >
                    {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
};

export default ReviewChecksSection;
