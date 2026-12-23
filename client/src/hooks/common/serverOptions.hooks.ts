import { useDebouncedValue } from '@/hooks/common/debounce.hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';

export interface ServerOption {
  value: string;
  label: string;
}

/** Rows asked for at once. Someone who does not see theirs types part of the name. */
export const OPTIONS_PAGE = { page: 0, size: 20 } as const;

/**
 * Options for a picker that searches on the server, so it finds everything
 * however long the list is. `search` must keep its identity between renders.
 */
export const useServerOptions = (
  search: (searchKey: string | undefined) => Promise<ServerOption[]>,
  { isActive = true, selected }: { isActive?: boolean; selected?: ServerOption } = {},
) => {
  const [text, setText] = useState('');
  const searchKey = useDebouncedValue(text.trim()) || undefined;
  const [found, setFound] = useState<ServerOption[]>([]);
  // Everything seen so far, so a choice keeps its name after another search.
  const [known, setKnown] = useState<ReadonlyMap<string, ServerOption>>(new Map());
  const [isLoading, setIsLoading] = useState(isActive);

  useEffect(() => {
    if (!isActive) return;
    let isCurrent = true;
    search(searchKey)
      .then((options) => {
        if (!isCurrent) return;
        setFound(options);
        setKnown((current) => new Map([...current, ...options.map((option) => [option.value, option] as const)]));
      })
      .catch(() => {
        if (isCurrent) setFound([]);
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [isActive, search, searchKey]);

  const labelOf = useCallback(
    (value?: string | null) =>
      value ? (known.get(value)?.label ?? (selected?.value === value ? selected.label : undefined)) : undefined,
    [known, selected?.label, selected?.value],
  );
  // The current choice is listed too, unless a search is looking for another.
  const options = useMemo(
    () =>
      selected && !searchKey && !found.some((option) => option.value === selected.value)
        ? [selected, ...found]
        : found,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [found, searchKey, selected?.label, selected?.value],
  );

  /** False only when there is nothing to choose at all, not when a search finds nothing. */
  const hasOptions = known.size > 0;
  return { options, onSearchChange: setText, labelOf, hasOptions, isLoading };
};
