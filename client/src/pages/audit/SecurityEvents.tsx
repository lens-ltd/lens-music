import Button from '@/components/inputs/Button';
import DatePicker from '@/components/inputs/DatePicker';
import Select from '@/components/inputs/Select';
import Table from '@/components/table/Table';
import { useI18n } from '@/i18n/i18n';
import { useFetchSecurityEventsQuery } from '@/state/api/apiQuerySlice';
import {
  SECURITY_EVENT_KINDS,
  type SecurityEvent,
  type SecurityEventKind,
} from '@/types/models/securityEvent.types';
import { formatDate } from '@/utils/strings.helper';
import { UnknownAction } from '@reduxjs/toolkit';
import { ColumnDef } from '@tanstack/react-table';
import moment from 'moment';
import { ChangeEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

interface Filters {
  kind?: SecurityEventKind;
  from?: Date;
  to?: Date;
}

const Person = ({ person }: { person: SecurityEvent['actor'] }) =>
  person ? (
    <Link to={`/users/${person.id}`} className="text-(--ink) underline-offset-2 hover:underline">
      {person.name}
    </Link>
  ) : null;

/** What was tried, refused or opened (SEC-24). */
const SecurityEvents = () => {
  const { t } = useI18n();
  const [filters, setFilters] = useState<Filters>({});
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);

  const change = (next: Filters) => {
    setFilters(next);
    setPage(0);
  };

  const { data, isFetching } = useFetchSecurityEventsQuery(
    {
      page,
      size,
      kind: filters.kind,
      from: filters.from && moment(filters.from).startOf('day').toISOString(),
      to: filters.to && moment(filters.to).endOf('day').toISOString(),
    },
    { refetchOnMountOrArgChange: true },
  );
  const hasFilters = Boolean(filters.kind || filters.from || filters.to);

  const columns = useMemo<ColumnDef<SecurityEvent>[]>(() => {
    const detail = ({ kind, details }: SecurityEvent): string | null => {
      if (!details) return null;
      if (kind === 'MFA_CHANGED') return t(`pages.security.detail.${details.change}`);
      if (kind === 'ROLE_CHANGED') return details.privileged ? t('pages.security.detail.staffAccess') : null;
      if (kind === 'PERMISSION_REFUSED') return `${details.method} ${details.route}`;
      if (kind === 'MASTER_OPENED' && details.deliveryId) {
        return t('pages.security.detail.package', { count: String(details.files) });
      }
      return null;
    };
    return [
      {
        header: t('pages.audit.column.when'),
        accessorKey: 'createdAt',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{formatDate(row.original.createdAt, 'D MMM YYYY, HH:mm')}</span>
        ),
      },
      {
        header: t('pages.security.column.event'),
        accessorKey: 'kind',
        cell: ({ row }) => (
          <div className="flex min-w-40 flex-col">
            <span className="text-(--ink)">{t(`pages.security.kind.${row.original.kind}`)}</span>
            {detail(row.original) ? (
              <span className="type-meta break-words">{detail(row.original)}</span>
            ) : null}
          </div>
        ),
      },
      {
        header: t('pages.audit.column.who'),
        accessorKey: 'actor',
        cell: ({ row }) =>
          row.original.actor ? <Person person={row.original.actor} /> : t('pages.security.notSignedIn'),
      },
      {
        header: t('pages.security.column.about'),
        accessorKey: 'subject',
        cell: ({ row }) => <Person person={row.original.subject} />,
      },
      {
        header: t('pages.security.column.ip'),
        accessorKey: 'ip',
        cell: ({ row }) => row.original.ip ?? '',
      },
    ];
  }, [t]);

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:max-w-[260px]" role="group" aria-label={t('pages.security.filter.kind')}>
          <Select
            placeholder={t('pages.security.filter.allKinds')}
            value={filters.kind ?? ''}
            options={[
              { value: '', label: t('pages.security.filter.allKinds') },
              ...SECURITY_EVENT_KINDS.map((kind) => ({ value: kind, label: t(`pages.security.kind.${kind}`) })),
            ]}
            onChange={(value) => change({ ...filters, kind: (value || undefined) as SecurityEventKind | undefined })}
          />
        </div>
        <div className="w-full sm:max-w-[220px]" role="group" aria-label={t('pages.audit.filter.from')}>
          <DatePicker
            placeholder={t('pages.audit.filter.from')}
            value={filters.from}
            toDate={filters.to}
            onChange={(value: ChangeEvent<HTMLInputElement>) => change({ ...filters, from: value as unknown as Date })}
          />
        </div>
        <div className="w-full sm:max-w-[220px]" role="group" aria-label={t('pages.audit.filter.to')}>
          <DatePicker
            placeholder={t('pages.audit.filter.to')}
            value={filters.to}
            fromDate={filters.from}
            onChange={(value: ChangeEvent<HTMLInputElement>) => change({ ...filters, to: value as unknown as Date })}
          />
        </div>
        {hasFilters ? <Button onClick={() => change({})}>{t('pages.audit.filter.clear')}</Button> : null}
      </div>
      <Table
        data={data?.data.rows ?? []}
        columns={columns}
        isLoading={isFetching}
        page={page}
        size={size}
        totalCount={data?.data.totalCount ?? 0}
        totalPages={data?.data.totalPages ?? 0}
        setPage={setPage as (page: number) => UnknownAction}
        setSize={setSize as (size: number) => UnknownAction}
        noDataMessage={t(hasFilters ? 'pages.security.emptyFiltered' : 'pages.security.empty')}
      />
    </div>
  );
};

export default SecurityEvents;
