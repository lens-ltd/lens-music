import { toast } from "sonner";
import {
  useResetUserMfaMutation,
  useSetUserRolesMutation,
  useSetUserStatusMutation,
} from "@/state/api/apiMutationSlice";
import { useI18n } from "@/i18n/i18n";
import { apiErrorMessage } from "@/utils/api-error";

/** Replaces the roles a user holds. Resolves true when the change was saved. */
export const useSetUserRoles = () => {
  const { t } = useI18n();
  const [setUserRoles, { isLoading }] = useSetUserRolesMutation();

  const save = async (id: string, roleIds: string[]) => {
    try {
      await setUserRoles({ id, roleIds }).unwrap();
      toast.success(t("pages.users.roles.saved"));
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, t("pages.users.roles.saveError")));
      return false;
    }
  };

  return { setUserRoles: save, isLoading };
};

/** Deactivates or reactivates an account. */
export const useSetUserStatus = () => {
  const { t } = useI18n();
  const [setUserStatus, { isLoading }] = useSetUserStatusMutation();

  const save = async (id: string, status: "ACTIVE" | "INACTIVE") => {
    try {
      await setUserStatus({ id, status }).unwrap();
      toast.success(
        t(status === "ACTIVE" ? "pages.users.status.reactivated" : "pages.users.status.deactivated"),
      );
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, t("pages.users.status.error")));
      return false;
    }
  };

  return { setUserStatus: save, isLoading };
};

/** Removes the authenticator app of someone who cannot use it any more. */
export const useResetUserMfa = () => {
  const { t } = useI18n();
  const [resetUserMfa, { isLoading }] = useResetUserMfaMutation();

  const reset = async (id: string) => {
    try {
      await resetUserMfa({ id }).unwrap();
      toast.success(t("pages.users.twoStep.done"));
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, t("pages.users.twoStep.error")));
      return false;
    }
  };

  return { resetUserMfa: reset, isLoading };
};
