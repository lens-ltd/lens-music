import type { ReactNode } from 'react';
import { useCan } from '@/hooks/auth/useCan';
import NoAccessPage from '@/pages/common/NoAccessPage';

interface RequirePermissionProps {
  /** The page opens when the user holds at least one of these. */
  any: string[];
  children: ReactNode;
}

/**
 * Wraps a page that needs a permission. Someone who reaches it without one,
 * by a typed address or an old link, sees the no-access page in its place.
 * The API refuses the same requests; this keeps the page from loading at all.
 */
export default function RequirePermission({ any, children }: RequirePermissionProps) {
  const can = useCan();
  return can(...any) ? <>{children}</> : <NoAccessPage />;
}
