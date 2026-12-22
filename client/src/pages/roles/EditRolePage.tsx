import Loader from "@/components/inputs/Loader";
import PageHeader from "@/components/layout/PageHeader";
import UserLayout from "@/containers/UserLayout";
import { useUpdateRole } from "@/hooks/roles/roleMutations.hooks";
import { useFetchRoleById } from "@/hooks/roles/roles.hooks";
import { useI18n } from "@/i18n/i18n";
import RoleForm from "@/pages/roles/RoleForm";
import { rolePermissionNames } from "@/pages/roles/permissionAreas";
import { useAppSelector } from "@/state/hooks";
import { capitalizeString } from "@/utils/strings.helper";
import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";

const EditRolePage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { updateRole, isUpdating } = useUpdateRole();
  const { fetchRoleById, isFetching: isLoadingRole } = useFetchRoleById();
  const { role } = useAppSelector((state) => state.role);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
  });

  useEffect(() => {
    if (id) {
      fetchRoleById({ id });
    }
  }, [id, fetchRoleById]);

  useEffect(() => {
    if (role) {
      setFormData({
        name: role.name || "",
        description: role.description || "",
      });
    }
  }, [role]);

  const permissions = useMemo(() => rolePermissionNames(role), [role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim() || !id) {
      return;
    }

    const success = await updateRole(id, {
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
    });

    if (success) {
      navigate(`/roles/${id}`);
    }
  };

  const breadcrumb = [
    { label: t("nav.roles"), to: "/roles" },
    ...(role?.name
      ? [{ label: capitalizeString(role.name), to: `/roles/${id}` }]
      : []),
    { label: t("pages.roles.edit") },
  ];

  if (isLoadingRole) {
    return (
      <UserLayout breadcrumb={breadcrumb}>
        <div className="flex min-h-[50vh] w-full items-center justify-center">
          <Loader className="text-(--signal)" />
        </div>
      </UserLayout>
    );
  }

  return (
    <UserLayout breadcrumb={breadcrumb}>
      <PageHeader
        title={t("pages.roles.edit")}
        description={t("pages.roles.editDescription")}
      />
      <RoleForm
        values={formData}
        onChange={setFormData}
        onSubmit={handleSubmit}
        permissions={permissions}
        permissionsNote={t("pages.roles.permissions.editNote")}
        submitLabel={t("pages.roles.save")}
        cancelRoute={`/roles/${id}`}
        isSubmitting={isUpdating}
      />
    </UserLayout>
  );
};

export default EditRolePage;
