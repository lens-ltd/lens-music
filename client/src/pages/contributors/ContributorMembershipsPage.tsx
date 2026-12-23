import { ActionRow } from "@/components/layout/PageFooter";
import Button from "@/components/inputs/Button";
import Input from "@/components/inputs/Input";
import Loader from "@/components/inputs/Loader";
import PageHeader from "@/components/layout/PageHeader";
import { iconButtonDangerClassName } from "@/constants/input.constants";
import UserLayout from "@/containers/UserLayout";
import { useGetContributor } from "@/hooks/contributors/contributor.hooks";
import { useFetchContributorMemberships } from "@/hooks/contributors/contributorMembership.hooks";
import { useI18n } from "@/i18n/i18n";
import { MIN_CONTRIBUTOR_SEARCH_CHARS } from "@/pages/tracks/components/trackForm.helpers";
import { useCreateContributorMembershipMutation } from "@/state/api/apiMutationSlice";
import { useLazyFetchContributorsQuery } from "@/state/api/apiQuerySlice";
import {
  setDeleteContributorMembershipModal,
  setSelectedContributorMembership,
} from "@/state/features/contributorMembershipSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { UUID } from "@/types/common.types";
import {
  Contributor,
  ContributorMembership,
} from "@/types/models/contributor.types";
import { formatPhone } from "@/utils/phone.helper";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { getContributorName } from "./contributorForm";
import DeleteContributorMembership from "./DeleteContributorMembership";

import { LuCheck, LuPlus, LuSearch, LuTrash2 } from "react-icons/lu";

const getContributorLabel = (contributor: Contributor, fallback: string) =>
  getContributorName(contributor) || contributor.email || fallback;

const ContributorMembershipsPage = () => {
  const { t } = useI18n();

  // NAVIGATION
  const { id } = useParams<{ id: UUID }>();

  // STATE
  const dispatch = useAppDispatch();
  const { contributor } = useAppSelector((state) => state.contributor);
  const { contributorMembershipsList, deleteContributorMembershipModal } =
    useAppSelector((state) => state.contributorMembership);
  const [showAddMember, setShowAddMember] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [selectedMemberLabel, setSelectedMemberLabel] = useState("");
  const [memberSearchTerm, setMemberSearchTerm] = useState("");
  const [memberSearchResults, setMemberSearchResults] = useState<Contributor[]>(
    [],
  );
  const [isMemberSearchPending, setIsMemberSearchPending] = useState(false);
  const latestSearchRequestRef = useRef(0);

  // FETCH CONTRIBUTOR
  const { getContributor, isFetching: isFetchingContributor } =
    useGetContributor();

  useEffect(() => {
    if (id) {
      getContributor({ id });
    }
  }, [getContributor, id]);

  // FETCH MEMBERSHIPS
  const {
    fetchContributorMemberships,
    isFetching: isFetchingMemberships,
    page,
    size,
  } = useFetchContributorMemberships();

  useEffect(() => {
    if (id && !deleteContributorMembershipModal) {
      fetchContributorMemberships({ page, size, parentContributorId: id });
    }
  }, [
    fetchContributorMemberships,
    page,
    size,
    id,
    deleteContributorMembershipModal,
  ]);

  // SEARCH CONTRIBUTORS FOR ADDING
  const [fetchContributors] = useLazyFetchContributorsQuery();

  const existingMemberIds = useMemo(
    () => new Set(contributorMembershipsList.map((m) => m.memberContributorId)),
    [contributorMembershipsList],
  );

  useEffect(() => {
    if (!showAddMember) {
      setMemberSearchResults([]);
      setIsMemberSearchPending(false);
      return;
    }

    const trimmedSearchTerm = memberSearchTerm.trim();

    if (trimmedSearchTerm.length < MIN_CONTRIBUTOR_SEARCH_CHARS) {
      setMemberSearchResults([]);
      setIsMemberSearchPending(false);
      return;
    }

    if (selectedMemberId && trimmedSearchTerm === selectedMemberLabel) {
      setMemberSearchResults([]);
      setIsMemberSearchPending(false);
      return;
    }

    const requestId = latestSearchRequestRef.current + 1;
    latestSearchRequestRef.current = requestId;

    setIsMemberSearchPending(true);

    const timeout = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await fetchContributors({
            page: 0,
            size: 10,
            searchKey: trimmedSearchTerm,
          }).unwrap();

          if (latestSearchRequestRef.current !== requestId) {
            return;
          }

          const rows =
            (response?.data?.rows as Contributor[] | undefined) || [];
          setMemberSearchResults(
            rows.filter(
              (candidate) =>
                candidate.id !== id && !existingMemberIds.has(candidate.id),
            ),
          );
        } catch (error) {
          if (latestSearchRequestRef.current !== requestId) {
            return;
          }

          setMemberSearchResults([]);
          const errorMessage =
            (error as { data?: { message?: string } })?.data?.message ||
            t("pages.contributors.members.searchError");
          toast.error(errorMessage);
        } finally {
          if (latestSearchRequestRef.current === requestId) {
            setIsMemberSearchPending(false);
          }
        }
      })();
    }, 2000);

    return () => {
      window.clearTimeout(timeout);
      setIsMemberSearchPending(false);
    };
  }, [
    existingMemberIds,
    fetchContributors,
    id,
    memberSearchTerm,
    selectedMemberId,
    selectedMemberLabel,
    showAddMember,
    t,
  ]);

  // CREATE MEMBERSHIP
  const [
    createMembership,
    {
      isLoading: isCreating,
      isSuccess: isCreateSuccess,
      isError: isCreateError,
      error: createError,
      reset: resetCreate,
    },
  ] = useCreateContributorMembershipMutation();

  useEffect(() => {
    if (isCreateError) {
      const errorMessage =
        (createError as { data?: { message?: string } })?.data?.message ||
        t("pages.contributors.members.addError");
      toast.error(errorMessage);
    }
    if (isCreateSuccess) {
      toast.success(t("pages.contributors.members.added"));
      resetCreate();
      setShowAddMember(false);
      setSelectedMemberId("");
      setSelectedMemberLabel("");
      setMemberSearchTerm("");
      setMemberSearchResults([]);
      if (id) {
        fetchContributorMemberships({ page, size, parentContributorId: id });
      }
    }
  }, [
    isCreateSuccess,
    isCreateError,
    createError,
    resetCreate,
    fetchContributorMemberships,
    id,
    page,
    size,
    t,
  ]);

  const handleAddMember = () => {
    if (!id || !selectedMemberId) return;
    createMembership({
      parentContributorId: id,
      memberContributorId: selectedMemberId,
    });
  };

  const unknownLabel = t("pages.contributors.members.unknown");

  const closeAddMember = () => {
    setShowAddMember(false);
    setSelectedMemberId("");
    setSelectedMemberLabel("");
    setMemberSearchTerm("");
    setMemberSearchResults([]);
  };

  const handleMemberSearchChange = (value: string) => {
    setMemberSearchTerm(value);

    if (selectedMemberId && value !== selectedMemberLabel) {
      setSelectedMemberId("");
      setSelectedMemberLabel("");
    }
  };

  const handleSelectMember = (member: Contributor) => {
    const label = getContributorLabel(member, unknownLabel);
    setSelectedMemberId(member.id);
    setSelectedMemberLabel(label);
    setMemberSearchTerm(label);
    setMemberSearchResults([]);
  };

  const groupName =
    contributor?.id === id ? getContributorName(contributor) : "";
  const groupLabel =
    groupName || t("pages.contributors.details.fallbackTitle");
  const trimmedSearch = memberSearchTerm.trim();

  return (
    <UserLayout
      breadcrumb={[
        { label: t("nav.contributors"), to: "/contributors" },
        { label: groupLabel, to: `/contributors/${id}` },
        { label: t("pages.contributors.members.title") },
      ]}
    >
      <PageHeader
        title={t("pages.contributors.members.title")}
        isLoading={isFetchingContributor && !groupName}
        description={t("pages.contributors.members.description", {
          name: groupName || t("pages.contributors.thisGroup"),
        })}
        action={
          showAddMember ? undefined : (
            <Button
              icon={LuPlus}
              primary
              onClick={(e) => {
                e.preventDefault();
                setShowAddMember(true);
              }}
            >
              {t("pages.contributors.members.add")}
            </Button>
          )
        }
      />
      <div className="flex w-full flex-col gap-6">
        {showAddMember && (
          <section className="flex flex-col gap-4 rounded-md bg-(--surface) p-4">
            <Input
              label={t("pages.contributors.members.search")}
              required
              value={memberSearchTerm}
              onChange={(event) => handleMemberSearchChange(event.target.value)}
              placeholder={t("pages.contributors.members.searchPlaceholder")}
              prefixIcon={LuSearch}
            />
            {trimmedSearch.length > 0 && !selectedMemberId && (
              <div className="rounded-md bg-(--paper)" aria-live="polite">
                {isMemberSearchPending ? (
                  <span className="flex items-center gap-2 px-3 py-2 type-body text-(--muted)">
                    <Loader size="small" className="text-(--muted)" />
                    {t("pages.contributors.members.searching")}
                  </span>
                ) : trimmedSearch.length < MIN_CONTRIBUTOR_SEARCH_CHARS ? (
                  <p className="px-3 py-2 type-body text-(--muted)">
                    {t("pages.contributors.members.minChars", {
                      count: MIN_CONTRIBUTOR_SEARCH_CHARS,
                    })}
                  </p>
                ) : memberSearchResults.length ? (
                  <ul className="m-0 max-h-56 list-none overflow-y-auto p-1">
                    {memberSearchResults.map((member) => {
                      const isSelected = selectedMemberId === member.id;

                      return (
                        <li key={member.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectMember(member)}
                            className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-(--surface) focus-visible:bg-(--surface) focus-visible:outline-hidden ${
                              isSelected ? "bg-(--signal-soft)" : ""
                            }`}
                          >
                            <span className="flex min-w-0 flex-col items-start">
                              <span className="type-body text-(--ink)">
                                {getContributorLabel(member, unknownLabel)}
                              </span>
                              <span className="type-meta">
                                {[
                                  member.type
                                    ? t(
                                        `pages.contributors.type.${member.type.toLowerCase()}`,
                                      )
                                    : undefined,
                                  member.email,
                                  formatPhone(member.phoneNumber),
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </span>
                            {isSelected && (
                              <LuCheck
                                className="size-4 shrink-0 text-(--signal)"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="px-3 py-2 type-body text-(--muted)">
                    {t("pages.contributors.members.noResults")}
                  </p>
                )}
              </div>
            )}
            <ActionRow>
              <Button
                className="bg-(--paper)"
                onClick={(e) => {
                  e.preventDefault();
                  closeAddMember();
                }}
              >
                {t("pages.contributors.cancel")}
              </Button>
              <Button
                primary
                isLoading={isCreating}
                disabled={!selectedMemberId}
                onClick={(e) => {
                  e.preventDefault();
                  handleAddMember();
                }}
              >
                {t("pages.contributors.members.addConfirm")}
              </Button>
            </ActionRow>
          </section>
        )}

        {isFetchingMemberships ? (
          <div className="flex flex-col gap-3" aria-hidden="true">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-11 animate-pulse rounded-md bg-(--surface)"
              />
            ))}
          </div>
        ) : contributorMembershipsList.length === 0 ? (
          !showAddMember && (
            <p className="type-body text-(--muted)">
              {t("pages.contributors.members.empty")}
            </p>
          )
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-(--line) border-y border-(--line) p-0">
            {contributorMembershipsList.map(
              (membership: ContributorMembership) => {
                const member = membership.memberContributor;
                const memberName = member
                  ? getContributorLabel(member, unknownLabel)
                  : unknownLabel;

                return (
                  <li
                    key={membership.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate type-body text-(--ink)">
                        {memberName}
                      </span>
                      <span className="truncate type-meta">
                        {[
                          member?.type
                            ? t(
                                `pages.contributors.type.${member.type.toLowerCase()}`,
                              )
                            : undefined,
                          member?.email,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={t("pages.contributors.members.remove", {
                        name: memberName,
                      })}
                      className={iconButtonDangerClassName}
                      onClick={(e) => {
                        e.preventDefault();
                        dispatch(setSelectedContributorMembership(membership));
                        dispatch(setDeleteContributorMembershipModal(true));
                      }}
                    >
                      <LuTrash2 className="size-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              },
            )}
          </ul>
        )}
      </div>
      <DeleteContributorMembership />
    </UserLayout>
  );
};

export default ContributorMembershipsPage;
