import { useCallback } from 'react';
import DebouncedInput from './DebouncedInput';

/** The search box above a list. It reports a new search once, when typing stops. */
const SearchField = ({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Says what the search looks at; shown inside the box. */
  label: string;
}) => {
  const report = useCallback(
    (next: string | number) => {
      const search = String(next).trim();
      if (search !== value) onChange(search);
    },
    [onChange, value],
  );
  return (
    <div className="w-full sm:max-w-[320px]" role="group" aria-label={label}>
      <DebouncedInput value={value} onChange={report} debounce={400} placeholder={label} />
    </div>
  );
};

export default SearchField;
