import { useCallback } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/i18n';
import { useResendEmailVerificationMutation } from '@/state/api/apiMutationSlice';
import { apiQuerySlice } from '@/state/api/apiQuerySlice';
import { setAccess } from '@/state/features/authSlice';
import { useAppDispatch, useAppSelector } from '@/state/hooks';
import type { User } from '@/types/models/user.types';
import { apiErrorMessage } from '@/utils/api-error';
import { needsEmailConfirmation } from '@/utils/emailConfirmation.helper';

/**
 * Whether the signed-in user still has to confirm their email, and the two
 * things a screen can do about it: send the link again, and ask the API
 * whether the address is confirmed now.
 */
export function useEmailConfirmation() {
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const { token, user } = useAppSelector((state) => state.auth);
  const [resendLink, { isLoading: isSending }] = useResendEmailVerificationMutation();
  const signedIn = Boolean(token && user?.id);

  const resend = useCallback(async () => {
    try {
      await resendLink().unwrap();
      toast.success(t('emailConfirmation.sent'));
    } catch (error) {
      toast.error(apiErrorMessage(error, t('emailConfirmation.sendFailed')));
    }
  }, [resendLink, t]);

  const refresh = useCallback(async (): Promise<User | undefined> => {
    if (!signedIn) return undefined;
    const request = dispatch(
      apiQuerySlice.endpoints.getMe.initiate(undefined, { forceRefetch: true, subscribe: false }),
    );
    try {
      const response = await request.unwrap();
      dispatch(setAccess(response.data));
      return response.data.user;
    } catch {
      return undefined;
    }
  }, [dispatch, signedIn]);

  return {
    signedIn,
    needsConfirmation: signedIn && needsEmailConfirmation(user),
    email: (user?.email as string | undefined) ?? '',
    resend,
    isSending,
    refresh,
  };
}
