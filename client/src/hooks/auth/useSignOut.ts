import { useCallback } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/i18n';
import { apiMutationSlice } from '@/state/api/apiMutationSlice';
import { apiQuerySlice } from '@/state/api/apiQuerySlice';
import { endSession } from '@/state/api/authorizedFetch';
import { clearSession } from '@/state/features/authSlice';
import { useAppDispatch } from '@/state/hooks';

/**
 * Ends the session on the server, then here, and leaves nothing of it for whoever signs in next.
 * The signed-in pages then make way for the sign-in page.
 */
export const useSignOut = () => {
  const { t } = useI18n();
  const dispatch = useAppDispatch();

  return useCallback(async () => {
    if (!(await endSession())) {
      toast.error(t('auth.signOutFailed'));
      return;
    }
    dispatch(clearSession());
    dispatch(apiQuerySlice.util.resetApiState());
    dispatch(apiMutationSlice.util.resetApiState());
  }, [dispatch, t]);
};
