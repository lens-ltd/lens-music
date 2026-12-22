import PageHeader from "@/components/layout/PageHeader";
import UserLayout from "@/containers/UserLayout";
import { useCreateRole } from "@/hooks/roles/roleMutations.hooks";
import { useI18n } from "@/i18n/i18n";
import RoleForm from "@/pages/roles/RoleForm";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

const CreateRolePage = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { createRole, isCreating } = useCreateRole();

  const [formData, setFormData] = useState({
    name: "",
    description: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      return;
    }

    const success = await createRole({
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
    });

    if (success) {
      navigate("/roles");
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
        permissions={[]}
        permissionsNote={t("pages.roles.permissions.createNote")}
        submitLabel={t("pages.roles.create")}
        cancelRoute="/roles"
        isSubmitting={isCreating}
      />
    </UserLayout>
  );
};

export default CreateRolePage;
