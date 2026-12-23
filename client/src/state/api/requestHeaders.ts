import store from 'store';

/**
 * Who is asking, and which workspace a list or a new record is for. The
 * workspace comes from this tab's state, not from storage that tabs share:
 * another tab switching must not move what this one is about to save.
 */
export const prepareRequestHeaders = (
  headers: Headers,
  { getState }: { getState: () => unknown },
): Headers => {
  const token = store.get('token');
  if (!token) return headers;
  headers.set('authorization', `Bearer ${token}`);
  const { workspace } = getState() as { workspace?: { activeId?: string } };
  if (workspace?.activeId) headers.set('x-workspace-id', workspace.activeId);
  return headers;
};
