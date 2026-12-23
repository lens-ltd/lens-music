import Loader from "@/components/inputs/Loader";
import PageHeader from "@/components/layout/PageHeader";
import UserLayout from "@/containers/UserLayout";
import { useUpdateRole } from "@/hooks/roles/roleMutations.hooks";
import { useFetchRoleById } from "@/hooks/roles/roles.hooks";
import { useI18n } from "@/i18n/i18n";
import RoleForm, { RoleFormValues } from "@/pages/roles/RoleForm";
import { useAppSelector } from "@/state/hooks";
import { capitalizeString } from "@/utils/strings.helper";
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";

const EditRolePage = () => {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { updateRole, isUpdating } = useUpdateRole();
  const { fetchRoleById, isFetching: isLoadingRole } = useFetchRoleById();
  const { role } = useAppSelector((state) => state.role);
  const loaded = role?.id === id ? role : undefined;

  const [formData, setFormData] = useState<RoleFormValues>({
    name: "",
    description: "",
    permissions: [],
  });

  useEffect(() => {
    if (id) {
      fetchRoleById({ id });
    }
  }, [id, fetchRoleById]);

  useEffect(() => {
    if (loaded) {
      setFormData({
        name: loaded.name || "",
        description: loaded.description || "",
        permissions: loaded.permissions ?? [],
      });
    }
  }, [loaded]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim() || !id || !loaded) {
      return;
    }

    const success = await updateRole(id, {
      ...(loaded.isSystem ? {} : { name: formData.name.trim() }),
      description: formData.description.trim() || null,
      ...(loaded.isSystem ? {} : { permissions: formData.permissions }),
    });

    if (success) {
      navigate(`/roles/${id}`);
    }
  };

  const breadcrumb = [
    { label: t("nav.roles"), to: "/roles" },
    ...(loaded?.name
      ? [{ label: capitalizeString(loaded.name), to: `/roles/${id}` }]
      : []),
    { label: t("pages.roles.edit") },
  ];

  if (isLoadingRole || !loaded) {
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
        description={t(
          loaded.isSystem ? "pages.roles.editDescriptionSystem" : "pages.roles.editDescription",
        )}
      />
      <RoleForm
        values={formData}
        onChange={setFormData}
        onSubmit={handleSubmit}
        isSystem={loaded.isSystem}
        submitLabel={t("pages.roles.save")}
        cancelRoute={`/roles/${id}`}
        isSubmitting={isUpdating}
      />
    </UserLayout>
  );
};

export default EditRolePage;
