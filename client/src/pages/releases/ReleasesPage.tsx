import { PERMISSIONS } from '@/constants/permission.constants';
import { useCan } from '@/hooks/auth/useCan';
import PageHeader from '@/components/layout/PageHeader';
import SearchField from '@/components/table/SearchField';
import Table from '@/components/table/Table';
import { useReleaseColumns } from '@/hooks/releases/columns.releases';
import UserLayout from '@/containers/UserLayout';
import { useStartRelease } from '@/hooks/releases/useStartRelease';
import { RootState } from '@/state/store';
import { useCallback, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Select from '@/components/inputs/Select';
import { ReleaseStatus } from '@/types/models/release.types';
import Button from '@/components/inputs/Button';
import { useFetchReleases } from '@/hooks/releases/release.hooks';
import ActingAsNotice from '@/components/layout/ActingAsNotice';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import DeleteRelease from './DeleteRelease';

import { LuPlus } from 'react-icons/lu';
import { useI18n } from '@/i18n/i18n';

const ReleasesPage = () => {
  const { t } = useI18n();
  const can = useCan();
  const navigate = useNavigate();
  const { actingAs } = useWorkspace();
  // STATE VARIABLES
  const [searchParams, setSearchParams] = useSearchParams();
  const { releasesList, deleteReleaseModal } = useSelector(
    (state: RootState) => state.release
  );

  // INITIALIZE FETCH RELEASES QUERY
  const { fetchReleases, isFetching, page, size, totalCount, totalPages, setPage, setSize } = useFetchReleases();
  const filters = useMemo(
    () => ({
      status: searchParams.get('status') || undefined,
      digitalReleaseDateFrom:
        searchParams.get('digitalReleaseDateFrom') || undefined,
      digitalReleaseDateTo:
        searchParams.get('digitalReleaseDateTo') || undefined,
      searchKey: searchParams.get('search') || undefined,
      artistId: actingAs?.id,
    }),
    [searchParams, actingAs?.id],
  );
  const hasFilters = Boolean(
    filters.searchKey ||
      filters.status ||
      filters.digitalReleaseDateFrom ||
      filters.digitalReleaseDateTo,
  );

  const search = useCallback(
    (value: string) =>
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set('search', value);
          else next.delete('search');
          return next;
        },
        { replace: true },
      ),
    [setSearchParams],
  );

  // FETCH RELEASES
  useEffect(() => {
    if (!deleteReleaseModal) {
      fetchReleases({ size, page, ...filters });
    }
  }, [fetchReleases, size, page, deleteReleaseModal, filters]);

  useEffect(() => {
    setPage(0);
  }, [filters, setPage]);

  const { releaseColumns } = useReleaseColumns();
  const { startRelease, isStarting } = useStartRelease();

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.releases')}
        description={t('pages.releases.description')}
        action={
          can(PERMISSIONS.CREATE_RELEASE) ? (
            <Button
              type="button"
              primary
              isLoading={isStarting}
              onClick={(e) => {
                e.preventDefault();
                void startRelease();
              }}
              icon={LuPlus}
            >
              {t('pages.releases.create')}
            </Button>
          ) : undefined
        }
      />
      <ActingAsNotice />
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <SearchField
            value={filters.searchKey ?? ''}
            onChange={search}
            label={t('pages.releases.search')}
          />
          <div className="w-full max-w-[220px]" role="group" aria-label={t('table.status')}>
            <Select
              value={filters.status ?? ''}
              options={[
                { value: '', label: t('pages.releases.allStatuses') },
                ...Object.values(ReleaseStatus).map((status) => ({
                  value: status,
                  label: t(`status.${status.toLowerCase()}`),
                })),
              ]}
              onChange={(value) => {
                const next = new URLSearchParams(searchParams);
                if (value) next.set('status', String(value));
                else next.delete('status');
                setSearchParams(next);
              }}
            />
          </div>
          {hasFilters ? (
            <Button
              onClick={(event) => {
                event.preventDefault();
                setSearchParams({});
              }}
            >
              {t('pages.releases.clearFilters')}
            </Button>
          ) : null}
        </div>
        <section className="w-full flex flex-col gap-2">
          <Table
            columns={releaseColumns}
            data={releasesList}
            page={page}
            size={size}
            totalCount={totalCount}
            totalPages={totalPages}
            setPage={setPage}
            setSize={setSize}
            isLoading={isFetching}
            rowClickHandler={(release) => navigate(`/releases/${release.id}`)}
            noDataMessage={t(hasFilters || actingAs ? 'pages.releases.emptyFiltered' : 'pages.releases.empty')}
          />
        </section>
      </div>
      <DeleteRelease />
    </UserLayout>
  );
};

export default ReleasesPage;
