import { OPTIONS_PAGE, ServerOption, useServerOptions } from '@/hooks/common/serverOptions.hooks';
import { useLazyFetchLabelsQuery } from '@/state/api/apiQuerySlice';
import type { Label } from '@/types/models/label.types';
import { useCallback } from 'react';

/** Labels to choose from, found by name. `workspaceId` leaves out those of other workspaces, which staff also see. */
export const useLabelOptions = ({
  isActive = true,
  selected,
  workspaceId,
}: { isActive?: boolean; selected?: ServerOption; workspaceId?: string } = {}) => {
  const [fetchLabels] = useLazyFetchLabelsQuery();
  const search = useCallback(
    async (searchKey?: string) => {
      const response = await fetchLabels({ ...OPTIONS_PAGE, searchKey }).unwrap();
      return ((response?.data?.rows as Array<Label & { workspaceId?: string }>) ?? [])
        .filter((label) => !workspaceId || label.workspaceId === workspaceId)
        .map((label) => ({ label: label.name, value: label.id as string }));
    },
    [fetchLabels, workspaceId],
  );
  return useServerOptions(search, { isActive, selected });
};
