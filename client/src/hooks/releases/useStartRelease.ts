import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/i18n';
import { useCreateReleaseMutation } from '@/state/api/apiMutationSlice';
import { getApiErrorMessage } from '@/utils/errors.helper';

/**
 * “Create release” makes an empty draft and opens its Music step. There is no
 * form to fill first: the title and everything else are asked in the wizard.
 */
export const useStartRelease = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [createRelease, { isLoading }] = useCreateReleaseMutation();

  const startRelease = useCallback(async () => {
    if (isLoading) return;
    try {
      const response = await createRelease().unwrap();
      navigate(`/releases/${response.data.id}/wizard`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('wizard.createFailed')));
    }
  }, [createRelease, isLoading, navigate, t]);

  return { startRelease, isStarting: isLoading };
};
