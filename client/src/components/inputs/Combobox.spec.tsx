import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import Combobox from './Combobox';

const OPTIONS = [
  { label: 'Burundi', value: 'BI' },
  { label: 'Kenya', value: 'KE' },
  { label: 'Rwanda', value: 'RW' },
];

describe('Combobox', () => {
  beforeAll(() => {
    // Not in jsdom; the list uses both.
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    Element.prototype.scrollIntoView ??= () => {};
  });

  it('chooses the first match with Enter after a search', () => {
    const onChange = vi.fn();
    render(<Combobox label="Country" options={OPTIONS} onChange={onChange} />);
    fireEvent.click(screen.getByRole('combobox'));
    const search = screen.getByPlaceholderText('Search options');
    fireEvent.change(search, { target: { value: 'ken' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('KE');
  });
});
