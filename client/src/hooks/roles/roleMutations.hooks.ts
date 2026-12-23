import { toast } from "sonner";
import {
  useCreateRoleMutation,
  useUpdateRoleMutation,
  useDeleteRoleMutation,
  useSetRolePermissionsMutation,
} from "@/state/api/apiMutationSlice";
import { useI18n } from "@/i18n/i18n";
import { apiErrorMessage } from "@/utils/api-error";

export const useCreateRole = () => {
  const { t } = useI18n();
  const [createRole, { isLoading: isCreating }] = useCreateRoleMutation();

  const handleCreateRole = async (data: {
    name: string;
    description?: string;
    permissions: string[];
  }): Promise<string | undefined> => {
    try {
      const response = await createRole(data).unwrap();
      toast.success(t("pages.roles.toast.created"));
      return response?.data?.id as string;
    } catch (error) {
      toast.error(apiErrorMessage(error, t("pages.roles.toast.createError")));
      return undefined;
    }
  };

  return { createRole: handleCreateRole, isCreating };
};

/**
 * Saves a role: its name and description, then its permissions when they are
 * given. A system role keeps its permissions, so none are sent for it.
 */
export const useUpdateRole = () => {
  const { t } = useI18n();
  const [updateRole, { isLoading: isUpdatingDetails }] = useUpdateRoleMutation();
  const [setPermissions, { isLoading: isUpdatingPermissions }] =
    useSetRolePermissionsMutation();

  const handleUpdateRole = async (
    id: string,
    data: { name?: string; description?: string | null; permissions?: string[] },
  ) => {
    try {
      const { permissions, ...details } = data;
      await updateRole({ id, body: details }).unwrap();
      if (permissions) await setPermissions({ id, permissions }).unwrap();
      toast.success(t("pages.roles.toast.updated"));
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, t("pages.roles.toast.updateError")));
      return false;
    }
  };

  return {
    updateRole: handleUpdateRole,
    isUpdating: isUpdatingDetails || isUpdatingPermissions,
  };
};

export const useDeleteRole = () => {
  const { t } = useI18n();
  const [deleteRole, { isLoading: isDeleting }] = useDeleteRoleMutation();

  const handleDeleteRole = async (id: string) => {
    try {
      await deleteRole(id).unwrap();
      toast.success(t("pages.roles.toast.deleted"));
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, t("pages.roles.toast.deleteError")));
      return false;
    }
  };

  return { deleteRole: handleDeleteRole, isDeleting };
};
