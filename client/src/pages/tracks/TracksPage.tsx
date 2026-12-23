import StatusBadge from '@/components/feedbacks/StatusBadge';
import PageHeader from '@/components/layout/PageHeader';
import SearchField from '@/components/table/SearchField';
import Table from '@/components/table/Table';
import UserLayout from '@/containers/UserLayout';
import { useI18n } from '@/i18n/i18n';
import { formatDuration } from '@/pages/releases/wizard/wizard.helpers';
import { useFetchTrackCatalogueQuery } from '@/state/api/apiQuerySlice';
import { type CatalogueTrack } from '@/types/models/catalogueTrack.types';
import { UnknownAction } from '@reduxjs/toolkit';
import { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

/** Every track across releases, found by title, release or ISRC (CAT-3). */
const TracksPage = () => {
  const { t } = useI18n();
  const [searchKey, setSearchKey] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const { data, isFetching, isError } = useFetchTrackCatalogueQuery(
    { page, size, searchKey: searchKey || undefined },
    { refetchOnMountOrArgChange: true },
  );

  const search = useCallback((value: string) => {
    setSearchKey(value);
    setPage(0);
  }, []);

  const columns = useMemo<ColumnDef<CatalogueTrack>[]>(
    () => [
      {
        header: t('pages.lyrics.column.track'),
        accessorKey: 'title',
        cell: ({ row: { original: track } }) => (
          <Link
            to={`/releases/${track.release.id}/tracks/${track.id}`}
            className="block min-w-32 break-words text-(--ink) underline-offset-4 hover:underline"
          >
            {track.titleVersion ? `${track.title} (${track.titleVersion})` : track.title}
          </Link>
        ),
      },
      {
        header: t('table.release'),
        accessorKey: 'release',
        cell: ({ row: { original: track } }) => (
          <Link
            to={`/releases/${track.release.id}`}
            className="block min-w-32 break-words underline-offset-4 hover:underline"
          >
            {track.release.title || t('pages.lyrics.untitled')}
          </Link>
        ),
      },
      {
        header: t('pages.tracks.field.isrc'),
        accessorKey: 'isrc',
        cell: ({ row: { original: track } }) => (
          <span className="whitespace-nowrap tabular-nums">{track.isrc || '—'}</span>
        ),
      },
      {
        header: t('pages.tracks.audio.duration'),
        accessorKey: 'durationMs',
        cell: ({ row: { original: track } }) => (
          <span className="tabular-nums">
            {track.durationMs ? formatDuration(track.durationMs) : '—'}
          </span>
        ),
      },
      {
        header: t('table.status'),
        accessorKey: 'status',
        cell: ({ row: { original: track } }) => <StatusBadge status={track.status} />,
      },
    ],
    [t],
  );

  return (
    <UserLayout>
      <PageHeader title={t('nav.tracks')} description={t('pages.trackList.description')} />
      <div className="flex w-full flex-col gap-4">
        <SearchField value={searchKey} onChange={search} label={t('pages.lyrics.search')} />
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
          noDataMessage={t(
            isError ? 'pages.lyrics.loadError' : searchKey ? 'table.noMatch' : 'pages.lyrics.noTracks',
          )}
        />
      </div>
    </UserLayout>
  );
};

export default TracksPage;
