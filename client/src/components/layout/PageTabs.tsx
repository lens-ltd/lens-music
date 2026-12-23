import { cn } from '@/lib/utils';
import { Link } from 'react-router-dom';

interface PageTabsProps {
  /** Read out before the links. */
  label: string;
  tabs: { to: string; label: string; isCurrent: boolean }[];
}

/** The parts of one page, each with an address of its own, so they are links. */
const PageTabs = ({ label, tabs }: PageTabsProps) => (
  <nav aria-label={label} className="mb-6 border-b border-(--line-soft)">
    <ul className="flex gap-6 overflow-x-auto">
      {tabs.map(({ to, label: text, isCurrent }) => (
        <li key={to}>
          <Link
            to={to}
            aria-current={isCurrent ? 'page' : undefined}
            className={cn(
              'block whitespace-nowrap border-b py-2 type-body',
              isCurrent
                ? 'border-(--signal) text-(--ink)'
                : 'border-transparent text-(--muted) hover:text-(--ink)',
            )}
          >
            {text}
          </Link>
        </li>
      ))}
    </ul>
  </nav>
);

export default PageTabs;
