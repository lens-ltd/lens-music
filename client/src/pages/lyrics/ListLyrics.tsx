import Button from '@/components/inputs/Button';
import Select from '@/components/inputs/Select';
import PageHeader from '@/components/layout/PageHeader';
import DebouncedInput from '@/components/table/DebouncedInput';
import Table from '@/components/table/Table';
import { PERMISSIONS } from '@/constants/permission.constants';
import UserLayout from '@/containers/UserLayout';
import { useCan } from '@/hooks/auth/useCan';
import { useI18n } from '@/i18n/i18n';
import { useFetchTrackCatalogueQuery } from '@/state/api/apiQuerySlice';
import { LYRICS_STATES, type CatalogueTrack, type LyricsState } from '@/types/models/catalogueTrack.types';
import { UnknownAction } from '@reduxjs/toolkit';
import { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

/** Every track with the state of its lyrics, and the step that comes next (CAT-1). */
const ListLyrics = () => {
  const { t } = useI18n();
  const can = useCan();
  const canCreate = can(PERMISSIONS.CREATE_LYRICS);
  const canSync = can(PERMISSIONS.SYNC_LYRICS);
  const [searchKey, setSearchKey] = useState('');
  const [lyrics, setLyrics] = useState<LyricsState>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);

  const { data, isFetching, isError } = useFetchTrackCatalogueQuery(
    { page, size, searchKey: searchKey || undefined, lyrics },
    { refetchOnMountOrArgChange: true },
  );

  const search = useCallback((value: string | number) => {
    setSearchKey(String(value).trim());
    setPage(0);
  }, []);

  const columns = useMemo<ColumnDef<CatalogueTrack>[]>(
    () => [
      {
        header: t('pages.lyrics.column.track'),
        accessorKey: 'title',
        cell: ({ row: { original: track } }) => (
          <div className="flex min-w-32 flex-col">
            <span className="text-(--ink) break-words">
              {track.titleVersion ? `${track.title} (${track.titleVersion})` : track.title}
            </span>
            <Link to={`/releases/${track.release.id}`} className="type-meta underline-offset-2 hover:underline">
              {track.release.title || t('pages.lyrics.untitled')}
            </Link>
          </div>
        ),
      },
      {
        header: t('pages.lyrics.column.lyrics'),
        accessorKey: 'lyrics',
        cell: ({ row: { original: track } }) => t(`pages.lyrics.state.${track.lyrics.state}`),
      },
      {
        header: t('table.actions'),
        accessorKey: 'actions',
        cell: ({ row: { original: { id, lyrics: { id: lyricsId, state }, hasAudio } } }) => {
          if (state === 'NONE') {
            return canCreate ? (
              <Button size="sm" route={`/lyrics/create?trackId=${id}`}>{t('pages.lyrics.rowAdd')}</Button>
            ) : null;
          }
          if (!canSync) return null;
          // Lines are timed while the song plays, so it has to be there.
          if (!hasAudio) return <span className="type-meta">{t('pages.lyrics.needsAudio')}</span>;
          return (
            <Button size="sm" route={`/lyrics/sync?trackId=${id}&lyricsId=${lyricsId}`}>
              {t(state === 'PLAIN' ? 'pages.lyrics.sync' : 'pages.lyrics.open')}
            </Button>
          );
        },
      },
    ],
    [canCreate, canSync, t],
  );

  return (
    <UserLayout>
      <PageHeader title={t('nav.lyrics')} description={t('pages.lyrics.description')} />
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:max-w-[320px]" role="group" aria-label={t('pages.lyrics.search')}>
            <DebouncedInput value={searchKey} onChange={search} debounce={400} placeholder={t('pages.lyrics.search')} />
          </div>
          <div className="w-full sm:max-w-[240px]" role="group" aria-label={t('pages.lyrics.filter')}>
            <Select
              placeholder={t('pages.lyrics.filter.all')}
              value={lyrics ?? ''}
              options={[
                { value: '', label: t('pages.lyrics.filter.all') },
                ...LYRICS_STATES.map((state) => ({ value: state, label: t(`pages.lyrics.state.${state}`) })),
              ]}
              onChange={(value) => {
                setLyrics((value || undefined) as LyricsState | undefined);
                setPage(0);
              }}
            />
          </div>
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
          noDataMessage={t(
            isError ? 'pages.lyrics.loadError' : searchKey || lyrics ? 'pages.lyrics.noMatch' : 'pages.lyrics.noTracks',
          )}
        />
      </div>
    </UserLayout>
  );
};

export default ListLyrics;
