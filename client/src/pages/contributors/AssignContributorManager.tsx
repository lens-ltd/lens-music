import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Combobox from "@/components/inputs/Combobox";
import Modal from "@/components/modals/Modal";
import {
  useAssignContributorManager,
  useFetchContributorManagers,
} from "@/hooks/contributors/contributor.hooks";
import { OPTIONS_PAGE, useServerOptions } from "@/hooks/common/serverOptions.hooks";
import { useLazyFetchUsersQuery } from "@/state/api/apiQuerySlice";
import type { User } from "@/types/models/user.types";
import {
  setAssignManagerModal,
} from "@/state/features/contributorSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/i18n";
import { getContributorName } from "./contributorForm";

const AssignContributorManager = () => {
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { assignManagerModal, contributor, managersList } = useAppSelector(
    (state) => state.contributor,
  );
  const [selectedUserId, setSelectedUserId] = useState<string>("");

  const [fetchUsers] = useLazyFetchUsersQuery();
  const { fetchManagers } = useFetchContributorManagers();
  const { assignManager, isLoading, data, isSuccess, isError, error, reset } =
    useAssignContributorManager();

  const closeModal = useCallback(() => {
    dispatch(setAssignManagerModal(false));
    setSelectedUserId("");
  }, [dispatch]);

  useEffect(() => {
    if (isSuccess) {
      toast.success(data?.message || t("pages.contributors.assign.done"));
      if (contributor?.id) {
        fetchManagers({ id: contributor.id });
      }
      reset();
      closeModal();
    }
  }, [isSuccess, data, reset, closeModal, contributor?.id, fetchManagers, t]);

  useEffect(() => {
    if (isError) {
      const message =
        (error as { data?: { message?: string } })?.data?.message ||
        t("pages.contributors.assign.error");
      toast.error(message);
      reset();
    }
  }, [isError, error, reset, t]);

  const assignedUserIds = useMemo(
    () => new Set<string>(managersList.map((m) => m.userId)),
    [managersList],
  );

  const searchUsers = useCallback(
    async (searchKey?: string) => {
      const response = await fetchUsers({ ...OPTIONS_PAGE, searchKey }).unwrap();
      return ((response?.data?.rows as User[]) ?? []).map((user) => ({
        value: user.id as string,
        label: user.email
          ? `${user.name || t("common.user")} (${user.email})`
          : user.name || (user.id as string),
      }));
    },
    [fetchUsers, t],
  );
  const users = useServerOptions(searchUsers, { isActive: assignManagerModal });

  return (
    <Modal
      isOpen={assignManagerModal}
      onClose={closeModal}
      heading={t("pages.contributors.assign.title")}
    >
      <article className="flex w-full flex-col gap-5">
        <p className="type-body text-(--muted)">
          {t("pages.contributors.assign.body", {
            name:
              getContributorName(contributor) ||
              t("pages.contributors.thisContributor"),
          })}
        </p>
        <Combobox
          label={t("common.user")}
          required
          placeholder={t("pages.contributors.assign.userPlaceholder")}
          options={users.options.filter((option) => !assignedUserIds.has(option.value))}
          onSearchChange={users.onSearchChange}
          triggerLabel={users.labelOf(selectedUserId)}
          value={selectedUserId}
          onChange={setSelectedUserId}
          isLoading={users.isLoading}
        />
        <ActionRow>
          <Button onClick={closeModal} disabled={isLoading}>
            {t("pages.contributors.cancel")}
          </Button>
          <Button
            primary
            submit
            isLoading={isLoading}
            disabled={!selectedUserId || !contributor?.id}
            onClick={(e) => {
              e.preventDefault();
              if (!contributor?.id || !selectedUserId) return;
              assignManager({ id: contributor.id, userId: selectedUserId });
            }}
          >
            {t("pages.contributors.assign.title")}
          </Button>
        </ActionRow>
      </article>
    </Modal>
  );
};

export default AssignContributorManager;
