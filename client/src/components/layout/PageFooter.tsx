import { FC, MouseEventHandler, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import Button from '../inputs/Button';

import { LuChevronLeft } from 'react-icons/lu';

/**
 * The row of actions that ends a form, a page or a modal: Cancel or Back at
 * the far left, the main action at the far right. A single action sits right.
 */
export const ActionRow: FC<{ children: ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <footer
    className={cn(
      'flex w-full flex-wrap items-center justify-between gap-3 [&>:only-child]:ml-auto',
      className,
    )}
  >
    {children}
  </footer>
);

/**
 * Back control, a secondary button with a chevron. Pass `route` for a plain
 * navigation link, or `onClick` for a button action.
 */
export const BackButton: FC<{
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLAnchorElement | HTMLButtonElement>;
  route?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  size?: 'md' | 'lg';
}> = ({ children, onClick, route, disabled, className, ariaLabel, size }) => (
  <Button
    route={route}
    onClick={onClick}
    disabled={disabled}
    size={size}
    icon={LuChevronLeft}
    className={className}
    aria-label={ariaLabel}
  >
    {children}
  </Button>
);

/** Bottom action bar for detail and form pages. */
export const PageFooter: FC<{
  back?: ReactNode;
  actions?: ReactNode;
  className?: string;
}> = ({ back, actions, className }) => (
  // Back stays on the left even when it is the only thing here.
  <ActionRow className={cn('pt-4', !actions && '[&>:only-child]:ml-0', className)}>
    {back}
    {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
  </ActionRow>
);
