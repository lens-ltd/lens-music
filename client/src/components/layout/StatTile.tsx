import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SkeletonLoader } from '@/components/inputs/Loader';
import { cn } from '@/lib/utils';

interface StatTileProps {
  label: string;
  value: ReactNode;
  /** One muted line under the figure. */
  hint?: ReactNode;
  /** Makes the whole tile a link. */
  to?: string;
  isLoading?: boolean;
}

/** One figure with its label. Use up to four in a StatTileRow. */
export const StatTile = ({ label, value, hint, to, isLoading }: StatTileProps) => {
  const body = (
    <>
      <p className="type-meta">{label}</p>
      <p className="mt-1 type-metric text-(--ink)">
        {isLoading ? <SkeletonLoader type="text" width="3rem" /> : value}
      </p>
      {hint && <p className="mt-1 type-meta">{hint}</p>}
    </>
  );
  const frame = 'block rounded-md border border-(--line) bg-(--paper) p-4';

  return to ? (
    <Link
      to={to}
      className={cn(
        frame,
        'transition-colors duration-(--dur-state) hover:border-(--line-strong)',
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={frame}>{body}</div>
  );
};

export const StatTileRow = ({
  children,
  label,
}: {
  children: ReactNode;
  label?: string;
}) => (
  <section
    aria-label={label}
    className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
  >
    {children}
  </section>
);

export default StatTile;
