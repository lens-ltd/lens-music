import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Combobox from "@/components/inputs/Combobox";
import Modal from "@/components/modals/Modal";
import {
  useAssignContributorManager,
  useFetchContributorManagers,
} from "@/hooks/contributors/contributor.hooks";
import { useFetchUsers } from "@/hooks/users/users.hooks";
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
  const { usersList } = useAppSelector((state) => state.user);
  const [selectedUserId, setSelectedUserId] = useState<string>("");

  const { fetchUsers, isFetching: usersLoading } = useFetchUsers();
  const { fetchManagers } = useFetchContributorManagers();
  const { assignManager, isLoading, data, isSuccess, isError, error, reset } =
    useAssignContributorManager();

  const closeModal = useCallback(() => {
    dispatch(setAssignManagerModal(false));
    setSelectedUserId("");
  }, [dispatch]);

  useEffect(() => {
    if (assignManagerModal) {
      fetchUsers({ page: 0, size: 100 });
    }
  }, [assignManagerModal, fetchUsers]);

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
    () => new Set(managersList.map((m) => m.userId)),
    [managersList],
  );

  const userOptions = useMemo(
    () =>
      (usersList || [])
        .filter((user) => user.id && !assignedUserIds.has(user.id))
        .map((user) => ({
          value: user.id,
          label: user.email
            ? `${user.name || t("common.user")} (${user.email})`
            : user.name || user.id,
        })),
    [usersList, assignedUserIds, t],
  );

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
          options={userOptions}
          value={selectedUserId}
          onChange={setSelectedUserId}
          isLoading={usersLoading}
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
