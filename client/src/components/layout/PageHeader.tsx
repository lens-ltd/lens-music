import type { ReactNode } from 'react';
import { SkeletonLoader } from '@/components/inputs/Loader';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: ReactNode;
  /** One muted line under the title. */
  description?: ReactNode;
  /** The page's single primary action; secondary ones may sit before it. */
  action?: ReactNode;
  /** Shown beside the title, e.g. a status pill. */
  meta?: ReactNode;
  isLoading?: boolean;
  className?: string;
}

/** The head of every signed-in page: title, one line, one primary action. */
const PageHeader = ({
  title,
  description,
  action,
  meta,
  isLoading,
  className,
}: PageHeaderProps) => (
  <header
    className={cn(
      'mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3',
      className,
    )}
  >
    <div className="min-w-0 flex-1 basis-64">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="type-page-title text-(--ink) [overflow-wrap:anywhere]">
          {isLoading ? <SkeletonLoader type="text" width="12rem" /> : title}
        </h1>
        {meta}
      </div>
      {description && (
        <p className="mt-1 max-w-[65ch] type-body text-(--muted)">
          {description}
        </p>
      )}
    </div>
    {action && (
      <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>
    )}
  </header>
);

export default PageHeader;
