import { OPTIONS_PAGE, useServerOptions } from '@/hooks/common/serverOptions.hooks';
import { getContributorName } from '@/pages/contributors/contributorForm';
import { useLazyFetchContributorsQuery } from '@/state/api/apiQuerySlice';
import type { Contributor } from '@/types/models/contributor.types';
import { useCallback } from 'react';

/** Contributors to choose a group from, found by name. `exceptId` cannot belong to itself. */
export const useGroupOptions = (isActive: boolean, exceptId?: string) => {
  const [fetchContributors] = useLazyFetchContributorsQuery();
  const search = useCallback(
    async (searchKey?: string) => {
      const response = await fetchContributors({ ...OPTIONS_PAGE, searchKey }).unwrap();
      return ((response?.data?.rows as Contributor[]) ?? [])
        .filter((row) => row.id !== exceptId)
        .map((row) => ({ label: getContributorName(row) ?? '', value: row.id as string }));
    },
    [exceptId, fetchContributors],
  );
  return useServerOptions(search, { isActive });
};
