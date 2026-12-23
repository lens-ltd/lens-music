import StatusBadge from '@/components/feedbacks/StatusBadge';
import Button from '@/components/inputs/Button';
import KeyValuePair, { KeyValueList } from '@/components/inputs/KeyValuePair';
import PageHeader from '@/components/layout/PageHeader';
import SectionCard from '@/components/layout/SectionCard';
import ExternalLink from '@/components/ui/ExternalLink';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';
import {
  useClaimVerificationRequestMutation,
  useReleaseVerificationRequestMutation,
} from '@/state/api/apiMutationSlice';
import {
  useGetVerificationReasonsQuery,
  useGetVerificationRequestQuery,
} from '@/state/api/apiQuerySlice';
import { useAppSelector } from '@/state/hooks';
import { VerificationDecision } from '@/types/models/verification.types';
import { apiErrorMessage } from '@/utils/api-error';
import { capitalizeString, formatDate } from '@/utils/strings.helper';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import ContributorVerification from './ContributorVerification';
import DecideVerification from './DecideVerification';
import VerificationEvidence from './VerificationEvidence';
import VerificationHistory from './VerificationHistory';
import { heldByMe, heldByOther, reasonKey } from './verification.helpers';

const DATE = 'DD MMM YYYY';

/** One verification request, with everything a reviewer needs to decide it. */
const VerificationRequestPage = () => {
  const { t } = useI18n();
  const { id = '' } = useParams<{ id: string }>();
  const userId = useAppSelector((state) => state.auth.user?.id);
  const [decision, setDecision] = useState<VerificationDecision>();

  const { data, isLoading, isError, refetch } = useGetVerificationRequestQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const { data: reasonsData } = useGetVerificationReasonsQuery();
  const [claim, { isLoading: isClaiming }] = useClaimVerificationRequestMutation();
  const [release, { isLoading: isReleasing }] = useReleaseVerificationRequestMutation();

  const request = data?.data;
  const claimMinutes = reasonsData?.data?.claimMinutes ?? 60;
  const name =
    request?.contributor.displayName || request?.contributor.name || t('pages.contributors.thisContributor');
  const isOpen = request?.status === 'PENDING';
  const isOwnRequest = Boolean(request?.requestedBy && request.requestedBy.id === userId);
  const mine = Boolean(request && heldByMe(request, userId, claimMinutes));
  const others = Boolean(request && heldByOther(request, userId, claimMinutes));
  const canDecide = isOpen && !isOwnRequest && !others;

  const run = async (action: typeof claim, failed: string) => {
    try {
      await action(id).unwrap();
      refetch();
    } catch (error) {
      toast.error(apiErrorMessage(error, t(failed)));
      refetch();
    }
  };

  return (
    <UserLayout>
      {isError ? (
        <>
          <PageHeader title={t('pages.verification.detail.notFound')} />
          <SectionCard bodyClassName="flex flex-col items-center gap-4 py-6 text-center">
            <p className="type-body text-(--muted)">{t('pages.verification.detail.notFoundBody')}</p>
            <Button route="/contributors/verification">{t('pages.verification.detail.back')}</Button>
          </SectionCard>
        </>
      ) : (
        <>
          <PageHeader
            title={t('pages.verification.detail.title', { name })}
            isLoading={isLoading}
            description={
              request
                ? t('pages.verification.history.asked', {
                    name: request.requestedBy?.name ?? t('pages.verification.someone'),
                    date: formatDate(request.createdAt, DATE),
                  })
                : undefined
            }
            meta={request ? <StatusBadge status={request.status} /> : undefined}
            action={
              isOpen && !isOwnRequest ? (
                mine ? (
                  <Button
                    isLoading={isReleasing}
                    onClick={(event) => {
                      event.preventDefault();
                      run(release, 'pages.verification.claim.releaseFailed');
                    }}
                  >
                    {t('pages.verification.claim.release')}
                  </Button>
                ) : !others ? (
                  <Button
                    isLoading={isClaiming}
                    onClick={(event) => {
                      event.preventDefault();
                      run(claim, 'pages.verification.claim.failed');
                    }}
                  >
                    {t('pages.verification.claim.take')}
                  </Button>
                ) : undefined
              ) : undefined
            }
          />
          {request && (
            <div className="flex w-full flex-col gap-4">
              {isOpen && (others || isOwnRequest || mine) && (
                <p className="rounded-md border border-(--line) bg-(--surface) px-3 py-2 type-body text-(--ink)">
                  {isOwnRequest
                    ? t('pages.verification.detail.ownRequest')
                    : others
                      ? t('pages.verification.heldBy', { name: request.claimedBy?.name ?? '' })
                      : t('pages.verification.claim.mine', { minutes: claimMinutes })}
                </p>
              )}

              <SectionCard
                title={t('pages.verification.detail.evidence')}
                description={t('pages.verification.detail.evidenceDescription')}
              >
                <VerificationEvidence request={request} />
              </SectionCard>

              <SectionCard
                title={t('pages.verification.detail.contributor')}
                action={
                  <Button route={`/contributors/${request.contributor.id}`}>
                    {t('pages.verification.detail.openContributor')}
                  </Button>
                }
              >
                <KeyValueList>
                  <KeyValuePair
                    keyText="name"
                    label={t('pages.verification.field.name')}
                    valueText={request.contributor.name || '—'}
                  />
                  <KeyValuePair
                    keyText="displayName"
                    label={t('pages.verification.field.displayName')}
                    valueText={request.contributor.displayName || '—'}
                  />
                  <KeyValuePair
                    keyText="type"
                    label={t('pages.verification.field.type')}
                    valueText={capitalizeString(request.contributor.type) || '—'}
                  />
                  <KeyValuePair
                    keyText="country"
                    label={t('pages.verification.field.country')}
                    valueText={request.contributor.country || '—'}
                  />
                  <KeyValuePair
                    keyText="isni"
                    label="ISNI"
                    valueText={request.contributor.isni || '—'}
                  />
                  <KeyValuePair
                    keyText="created"
                    label={t('pages.verification.field.created')}
                    valueText={formatDate(request.contributor.createdAt, DATE)}
                  />
                </KeyValueList>
                {(request.contributor.profileLinks ?? []).length > 0 && (
                  <div className="mt-4 flex flex-col gap-1.5">
                    <h3 className="type-label text-(--muted)">
                      {t('pages.verification.detail.profileLinks')}
                    </h3>
                    <ul className="flex flex-col gap-1.5">
                      {(request.contributor.profileLinks ?? []).map((link) => (
                        <li key={`${link.type}:${link.url}`} className="type-body [overflow-wrap:anywhere]">
                          <ExternalLink href={link.url}>{link.url}</ExternalLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </SectionCard>

              <SectionCard
                title={t('pages.verification.detail.sameName')}
                description={t('pages.verification.detail.sameNameDescription')}
              >
                {request.sameName.length === 0 ? (
                  <p className="type-body text-(--muted)">{t('pages.verification.detail.sameNameNone')}</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-(--line)">
                    {request.sameName.map((other) => (
                      <li
                        key={other.id}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0"
                      >
                        <span className="flex min-w-0 flex-col">
                          <Link
                            to={`/contributors/${other.id}`}
                            className="type-body text-(--ink) underline-offset-2 hover:underline [overflow-wrap:anywhere]"
                          >
                            {other.displayName || other.name}
                          </Link>
                          <span className="type-caption text-(--muted)">
                            {t('pages.verification.detail.addedBy', {
                              name: other.createdBy?.name ?? t('pages.verification.someone'),
                              date: formatDate(other.createdAt, DATE),
                            })}
                          </span>
                        </span>
                        <ContributorVerification status={other.verificationStatus} />
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              {request.contributorHistory.length > 0 && (
                <SectionCard title={t('pages.verification.detail.earlier')}>
                  <VerificationHistory requests={request.contributorHistory} />
                </SectionCard>
              )}

              <SectionCard
                title={t('pages.verification.detail.requester')}
                description={
                  request.requestedBy
                    ? `${request.requestedBy.name} · ${request.requestedBy.email ?? ''}`
                    : undefined
                }
              >
                {request.requesterHistory.length === 0 ? (
                  <p className="type-body text-(--muted)">{t('pages.verification.detail.requesterNone')}</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-(--line)">
                    {request.requesterHistory.map((earlier) => (
                      <li
                        key={earlier.id}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0"
                      >
                        <span className="flex min-w-0 flex-col">
                          <Link
                            to={`/contributors/verification/${earlier.id}`}
                            className="type-body text-(--ink) underline-offset-2 hover:underline [overflow-wrap:anywhere]"
                          >
                            {earlier.contributor.name}
                          </Link>
                          <span className="type-caption text-(--muted)">
                            {formatDate(earlier.createdAt, DATE)}
                            {earlier.reasonCode ? ` · ${t(reasonKey(earlier.reasonCode))}` : ''}
                          </span>
                        </span>
                        <StatusBadge status={earlier.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              {isOpen ? (
                <SectionCard
                  title={t('pages.verification.decide.section')}
                  description={t('pages.verification.decide.sectionDescription')}
                >
                  <div className="flex flex-wrap gap-2">
                    <Button primary disabled={!canDecide} onClick={() => setDecision('APPROVED')}>
                      {t('pages.verification.decide.confirm.APPROVED')}
                    </Button>
                    <Button disabled={!canDecide} onClick={() => setDecision('NEEDS_INFO')}>
                      {t('pages.verification.decide.confirm.NEEDS_INFO')}
                    </Button>
                    <Button danger disabled={!canDecide} onClick={() => setDecision('REJECTED')}>
                      {t('pages.verification.decide.confirm.REJECTED')}
                    </Button>
                  </div>
                </SectionCard>
              ) : (
                <SectionCard title={t('pages.verification.detail.decision')}>
                  <KeyValueList>
                    <KeyValuePair
                      keyText="decidedBy"
                      label={t('pages.verification.field.decidedBy')}
                      valueText={request.reviewedBy?.name || '—'}
                    />
                    <KeyValuePair
                      keyText="decidedOn"
                      label={t('pages.verification.field.decidedOn')}
                      valueText={formatDate(request.reviewedAt ?? undefined, DATE) || '—'}
                    />
                    <KeyValuePair
                      keyText="reason"
                      label={t('pages.verification.decide.reason')}
                      valueText={t(reasonKey(request.reasonCode))}
                    />
                    <KeyValuePair
                      keyText="note"
                      label={t('pages.verification.decide.note')}
                      valueText={request.reasonNote || '—'}
                    />
                  </KeyValueList>
                </SectionCard>
              )}
            </div>
          )}
          <DecideVerification
            decision={decision}
            onClose={() => setDecision(undefined)}
            onDecided={refetch}
            requestId={id}
            contributorName={name}
            reasons={decision ? (reasonsData?.data?.reasons[decision] ?? []) : []}
          />
        </>
      )}
    </UserLayout>
  );
};

export default VerificationRequestPage;
