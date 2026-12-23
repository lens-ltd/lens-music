import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useServerOptions } from './serverOptions.hooks';

const all = ['Ada', 'Bela', 'Cleo'].map((label) => ({ value: label.toLowerCase(), label }));
const makeSearch = () =>
  vi.fn(async (key?: string) => all.filter(({ label }) => !key || label.toLowerCase().includes(key)));

describe('useServerOptions', () => {
  it('asks the server for what is typed, and remembers the names it has seen', async () => {
    const search = makeSearch();
    const { result } = renderHook(() => useServerOptions(search));
    await waitFor(() => expect(result.current.options).toEqual(all));

    act(() => result.current.onSearchChange(' cle '));
    await waitFor(() => expect(result.current.options.map(({ label }) => label)).toEqual(['Cleo']));
    expect(search).toHaveBeenLastCalledWith('cle');
    expect(result.current.labelOf('ada')).toBe('Ada');
  });

  it('lists a choice the first page does not hold', async () => {
    const search = makeSearch();
    const selected = { value: 'zoe', label: 'Zoe' };
    const { result } = renderHook(() => useServerOptions(search, { selected }));
    await waitFor(() => expect(result.current.options).toHaveLength(4));
    expect(result.current.options[0]).toEqual(selected);
    expect(result.current.labelOf('zoe')).toBe('Zoe');
  });

  it('asks nothing until it is needed', () => {
    const search = makeSearch();
    renderHook(() => useServerOptions(search, { isActive: false }));
    expect(search).not.toHaveBeenCalled();
  });
});
