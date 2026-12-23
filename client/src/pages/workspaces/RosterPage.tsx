import { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import Button from '@/components/inputs/Button';
import PageHeader from '@/components/layout/PageHeader';
import Table from '@/components/table/Table';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import { useCan } from '@/hooks/auth/useCan';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useI18n } from '@/i18n/i18n';
import ContributorVerification from '@/pages/contributors/ContributorVerification';
import { useFetchWorkspaceRosterQuery } from '@/state/api/apiQuerySlice';
import { setActingAs } from '@/state/features/workspaceSlice';
import { useAppDispatch } from '@/state/hooks';
import type { ContributorVerificationStatus } from '@/types/models/contributor.types';
import type { RosterArtist } from '@/types/models/workspace.types';
import AddMemberModal from './AddMemberModal';

/** A label's artists: how far each is verified and what they have released. */
const RosterPage = () => {
  const { t } = useI18n();
  const can = useCan();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { active, isLabel, isOwner } = useWorkspace();
  const [inviting, setInviting] = useState(false);
  const { data, isFetching, isError } = useFetchWorkspaceRosterQuery(
    { id: active?.id ?? '' },
    { skip: !isLabel, refetchOnMountOrArgChange: true },
  );

  const columns = useMemo<ColumnDef<RosterArtist>[]>(
    () => [
      {
        header: t('table.name'),
        accessorKey: 'name',
        cell: ({ row }) => (
          <Link
            to={`/contributors/${row.original.id}`}
            className="text-(--ink) underline-offset-4 hover:underline"
          >
            {row.original.displayName || row.original.name}
          </Link>
        ),
      },
      {
        header: t('pages.contributors.col.verification'),
        accessorKey: 'verificationStatus',
        cell: ({ row }) => (
          <ContributorVerification
            status={row.original.verificationStatus as ContributorVerificationStatus}
          />
        ),
      },
      { header: t('nav.releases'), accessorKey: 'releaseCount' },
      { header: t('status.live'), accessorKey: 'liveCount' },
      {
        header: t('table.actions'),
        accessorKey: 'actions',
        cell: ({ row }) => (
          <Button
            onClick={() => {
              const { id, name, displayName } = row.original;
              dispatch(setActingAs({ id, name: displayName || name }));
              navigate('/releases');
            }}
          >
            {t('workspaces.roster.actAs')}
          </Button>
        ),
      },
    ],
    [dispatch, navigate, t],
  );

  if (active && !isLabel) return <Navigate to="/workspace" replace />;

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.roster')}
        description={t('workspaces.roster.description')}
        action={
          <div className="flex flex-wrap gap-2">
            {isOwner && (
              <Button onClick={() => setInviting(true)}>{t('workspaces.roster.invite')}</Button>
            )}
            {can(PERMISSIONS.CREATE_CONTRIBUTOR) && (
              <Button icon={LuPlus} primary route="/contributors/create">
                {t('workspaces.roster.add')}
              </Button>
            )}
          </div>
        }
      />
      <Table
        columns={columns}
        data={data?.data ?? []}
        isLoading={isFetching}
        showPagination={false}
        noDataMessage={t(isError ? 'workspaces.roster.loadFailed' : 'workspaces.roster.empty')}
      />
      {active && (
        <AddMemberModal
          workspaceId={active.id}
          isOpen={inviting}
          onClose={() => setInviting(false)}
        />
      )}
    </UserLayout>
  );
};

export default RosterPage;
