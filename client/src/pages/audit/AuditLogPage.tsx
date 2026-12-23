import Button from '@/components/inputs/Button';
import DatePicker from '@/components/inputs/DatePicker';
import Select from '@/components/inputs/Select';
import PageHeader from '@/components/layout/PageHeader';
import DebouncedInput from '@/components/table/DebouncedInput';
import Table from '@/components/table/Table';
import UserLayout from '@/containers/UserLayout';
import { useAuditLogColumns } from '@/hooks/audit/columns.auditLog';
import { usePagination } from '@/hooks/common/pagination.hooks';
import { useI18n } from '@/i18n/i18n';
import AuditLogDetails from '@/pages/audit/AuditLogDetails';
import { AUDIT_ENTITY_TYPES } from '@/pages/audit/auditLog.helpers';
import { useFetchAuditLogsQuery } from '@/state/api/apiQuerySlice';
import type { AuditLog } from '@/types/models/auditLog.types';
import moment from 'moment';
import { ChangeEvent, useCallback, useEffect, useMemo, useState } from 'react';

interface AuditFilterState {
  action: string;
  entityType: string;
  from?: Date;
  to?: Date;
}

const emptyFilters: AuditFilterState = { action: '', entityType: '' };

const AuditLogPage = () => {
  const { t } = useI18n();
  const [filters, setFilters] = useState<AuditFilterState>(emptyFilters);
  const [selected, setSelected] = useState<AuditLog | null>(null);

  const {
    page,
    size,
    totalCount,
    totalPages,
    setPage,
    setSize,
    setTotalCount,
    setTotalPages,
  } = usePagination();

  const changeFilters = useCallback(
    (patch: Partial<AuditFilterState>) => {
      setFilters((current) => {
        const changed = (Object.keys(patch) as (keyof AuditFilterState)[]).some(
          (key) => current[key] !== patch[key],
        );
        return changed ? { ...current, ...patch } : current;
      });
      setPage(0);
    },
    [setPage],
  );

  const clearFilters = useCallback(() => {
    setFilters(emptyFilters);
    setPage(0);
  }, [setPage]);

  const changeAction = useCallback(
    (value: string | number) => changeFilters({ action: String(value).trim() }),
    [changeFilters],
  );

  const query = useMemo(
    () => ({
      page,
      size,
      action: filters.action || undefined,
      entityType: filters.entityType || undefined,
      from: filters.from ? moment(filters.from).startOf('day').toISOString() : undefined,
      to: filters.to ? moment(filters.to).endOf('day').toISOString() : undefined,
    }),
    [filters, page, size],
  );

  const { data, isFetching } = useFetchAuditLogsQuery(query, {
    refetchOnMountOrArgChange: true,
  });

  useEffect(() => {
    if (!data?.data) return;
    setTotalCount(data.data.totalCount ?? 0);
    setTotalPages(data.data.totalPages ?? 0);
  }, [data, setTotalCount, setTotalPages]);

  const rows: AuditLog[] = data?.data?.rows ?? [];
  const hasFilters = Boolean(
    filters.action || filters.entityType || filters.from || filters.to,
  );

  const { auditLogColumns } = useAuditLogColumns(setSelected);

  return (
    <UserLayout>
      <PageHeader
        title={t('nav.auditLog')}
        description={t('pages.audit.description')}
      />
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div
            className="w-full sm:max-w-[260px]"
            role="group"
            aria-label={t('pages.audit.filter.action')}
          >
            <DebouncedInput
              value={filters.action}
              onChange={changeAction}
              debounce={400}
              placeholder={t('pages.audit.filter.action')}
            />
          </div>
          <div
            className="w-full sm:max-w-[200px]"
            role="group"
            aria-label={t('pages.audit.filter.type')}
          >
            <Select
              placeholder={t('pages.audit.filter.allTypes')}
              value={filters.entityType}
              options={[
                { value: '', label: t('pages.audit.filter.allTypes') },
                ...AUDIT_ENTITY_TYPES.map((type) => ({
                  value: type,
                  label: t(`pages.audit.type.${type}`),
                })),
              ]}
              onChange={(value) => changeFilters({ entityType: value })}
            />
          </div>
          <div
            className="w-full sm:max-w-[220px]"
            role="group"
            aria-label={t('pages.audit.filter.from')}
          >
            <DatePicker
              placeholder={t('pages.audit.filter.from')}
              value={filters.from}
              toDate={filters.to}
              onChange={(value: ChangeEvent<HTMLInputElement>) =>
                changeFilters({ from: value as unknown as Date })
              }
            />
          </div>
          <div
            className="w-full sm:max-w-[220px]"
            role="group"
            aria-label={t('pages.audit.filter.to')}
          >
            <DatePicker
              placeholder={t('pages.audit.filter.to')}
              value={filters.to}
              fromDate={filters.from}
              onChange={(value: ChangeEvent<HTMLInputElement>) =>
                changeFilters({ to: value as unknown as Date })
              }
            />
          </div>
          {hasFilters ? (
            <Button onClick={clearFilters}>
              {t('pages.audit.filter.clear')}
            </Button>
          ) : null}
        </div>
        <Table
          data={rows}
          columns={auditLogColumns}
          isLoading={isFetching}
          page={page}
          size={size}
          totalCount={totalCount}
          totalPages={totalPages}
          setPage={setPage}
          setSize={setSize}
          noDataMessage={t(hasFilters ? 'pages.audit.emptyFiltered' : 'pages.audit.empty')}
        />
      </div>
      <AuditLogDetails entry={selected} onClose={() => setSelected(null)} />
    </UserLayout>
  );
};

export default AuditLogPage;
