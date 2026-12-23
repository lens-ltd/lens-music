import { useState } from 'react';
import { toast } from 'sonner';
import StatusBadge from '@/components/feedbacks/StatusBadge';
import Button from '@/components/inputs/Button';
import SectionCard from '@/components/layout/SectionCard';
import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useI18n } from '@/i18n/i18n';
import { useWithdrawSplitMutation } from '@/state/api/apiMutationSlice';
import { useFetchTrackSplitsQuery } from '@/state/api/apiQuerySlice';
import { SplitSheet } from '@/types/models/split.types';
import { apiErrorMessage } from '@/utils/api-error';
import { formatBasisPoints } from '@/utils/percent';
import { payeeName } from '@/utils/deletedAccount';
import { formatDate } from '@/utils/strings.helper';
import ProposeSplitModal from './ProposeSplitModal';

const Shares = ({ sheet }: { sheet: SplitSheet }) => {
  const { t, language } = useI18n();
  return (
    <ul className="flex flex-col">
      {sheet.shares.map(({ id, email, basisPoints, status }) => (
        <li
          key={id}
          className="flex min-h-10 items-center gap-4 border-b border-(--line-soft) py-2 type-body last:border-b-0"
        >
          <span className="min-w-0 flex-1 truncate text-(--ink)">{email ? payeeName(email, t) : t('splits.owner')}</span>
          {sheet.status === 'WAITING' && email && <StatusBadge status={status} />}
          <span className="w-16 shrink-0 text-right tabular-nums text-(--ink)">
            {formatBasisPoints(basisPoints, language)}
          </span>
        </li>
      ))}
    </ul>
  );
};

/** How a track's earnings are shared. For the owners of the release's workspace. */
const TrackSplitsPanel = ({ trackId, workspaceId }: { trackId: string; workspaceId?: string }) => {
  const { t } = useI18n();
  const can = useCan();
  const { workspaces } = useWorkspace();
  const isOwner = workspaces.some(({ id, role }) => id === workspaceId && role === 'OWNER');
  const isShown = isOwner && can(PERMISSIONS.READ_EARNINGS);
  const { data, error, refetch } = useFetchTrackSplitsQuery(trackId, {
    skip: !isShown,
    refetchOnMountOrArgChange: true,
  });
  const [withdraw, { isLoading: isWithdrawing }] = useWithdrawSplitMutation();
  const [isEditing, setIsEditing] = useState(false);
  if (!isShown) return null;

  const sheets = data?.data ?? [];
  const waiting = sheets.find(({ status }) => status === 'WAITING');
  const active = sheets
    .filter(({ status }) => status === 'ACTIVE')
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const declined = sheets[0]?.status === 'DECLINED' ? sheets[0] : undefined;
  const from = (sheet: SplitSheet) =>
    t('splits.from', { date: formatDate(sheet.effectiveFrom, 'D MMM YYYY') });

  const takeBack = async () => {
    try {
      await withdraw(trackId).unwrap();
      toast.success(t('splits.withdrawn'));
      await refetch();
    } catch (failure) {
      toast.error(apiErrorMessage(failure, t('splits.withdraw.error')));
    }
  };

  return (
    <SectionCard
      title={t('splits.title')}
      description={t('splits.description')}
      action={
        data && !waiting && can(PERMISSIONS.UPDATE_TRACK) ? (
          <Button onClick={() => setIsEditing(true)}>
            {t(active.length ? 'splits.change' : 'splits.setUp')}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-6">
        {error && (
          <p className="type-body text-(--muted)">{apiErrorMessage(error, t('splits.loadError'))}</p>
        )}
        {waiting && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-4">
              <p className="type-body text-(--muted)">
                {t('splits.waiting')} {from(waiting)}
              </p>
              <Button isLoading={isWithdrawing} onClick={() => void takeBack()}>
                {t('splits.withdraw')}
              </Button>
            </div>
            <Shares sheet={waiting} />
          </div>
        )}
        {declined && (
          <p className="type-body text-(--danger)">
            {t('splits.declined', {
              email: declined.shares.find(({ status }) => status === 'DECLINED')?.email ?? '',
            })}
          </p>
        )}
        {active.map((sheet) => (
          <div key={sheet.id} className="flex flex-col gap-2">
            <p className="type-body text-(--muted)">{from(sheet)}</p>
            <Shares sheet={sheet} />
          </div>
        ))}
        {data && !active.length && !waiting && (
          <p className="type-body text-(--ink)">{t('splits.none')}</p>
        )}
      </div>
      <ProposeSplitModal
        trackId={trackId}
        current={active[0]}
        isOpen={isEditing}
        onClose={() => {
          setIsEditing(false);
          void refetch();
        }}
      />
    </SectionCard>
  );
};

export default TrackSplitsPanel;
