import PageHeader from "@/components/layout/PageHeader";
import UserLayout from "@/containers/UserLayout";
import { useCreateRole } from "@/hooks/roles/roleMutations.hooks";
import { useI18n } from "@/i18n/i18n";
import RoleForm, { RoleFormValues } from "@/pages/roles/RoleForm";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

const CreateRolePage = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { createRole, isCreating } = useCreateRole();

  const [formData, setFormData] = useState<RoleFormValues>({
    name: "",
    description: "",
    permissions: [],
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      return;
    }

    const id = await createRole({
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
      permissions: formData.permissions,
    });

    if (id) {
      navigate(`/roles/${id}`);
    }
  };

  return (
    <UserLayout
      breadcrumb={[
        { label: t("nav.roles"), to: "/roles" },
        { label: t("pages.roles.create") },
      ]}
    >
      <PageHeader
        title={t("pages.roles.create")}
        description={t("pages.roles.createDescription")}
      />
      <RoleForm
        values={formData}
        onChange={setFormData}
        onSubmit={handleSubmit}
        submitLabel={t("pages.roles.create")}
        cancelRoute="/roles"
        isSubmitting={isCreating}
      />
    </UserLayout>
  );
};

export default CreateRolePage;
