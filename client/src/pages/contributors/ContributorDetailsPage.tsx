import Button from "@/components/inputs/Button";
import { KeyValueList, KeyValuePair } from "@/components/inputs/KeyValuePair";
import StatusBadge from "@/components/feedbacks/StatusBadge";
import PageHeader from "@/components/layout/PageHeader";
import SectionCard from "@/components/layout/SectionCard";
import Table from "@/components/table/Table";
import { getCountryName } from "@/constants/countries.constants";
import { PERMISSIONS } from "@/constants/permission.constants";
import UserLayout from "@/containers/UserLayout";
import { useMemberContributorMembershipsColumns } from "@/hooks/contributors/columns.contributorMemberships";
import {
  useFetchContributorManagers,
  useGetContributor,
} from "@/hooks/contributors/contributor.hooks";
import { useFetchContributorMemberships } from "@/hooks/contributors/contributorMembership.hooks";
import { useI18n } from "@/i18n/i18n";
import { useFetchContributorVerificationRequestsQuery } from "@/state/api/apiQuerySlice";
import RequestVerification from "./RequestVerification";
import VerificationHistory from "./VerificationHistory";
import {
  setAssignManagerModal,
  setSelectedManager,
  setUnassignManagerModal,
} from "@/state/features/contributorSlice";
import { useAppDispatch, useAppSelector } from "@/state/hooks";
import { UUID } from "@/types/common.types";
import {
  Contributor,
  ContributorProfileLinkType,
  ContributorType,
  ContributorVerificationStatus,
} from "@/types/models/contributor.types";
import { formatPhone } from "@/utils/phone.helper";
import { formatDate } from "@/utils/strings.helper";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import AssignContributorManager from "./AssignContributorManager";
import {
  GROUP_CONTRIBUTOR_TYPES,
  socialProfileFields,
  storeProfileFields,
} from "./contributorForm";
import { isHttpUrl } from "@/utils/webAddress.helper";
import { getContributorName } from "./contributorForm";
import UnassignContributorManager from "./UnassignContributorManager";

import { LuBadgeCheck, LuPlus, LuSquarePen } from "react-icons/lu";

type FieldConfig = {
  keyText: string;
  label: string;
  valueText?: string;
};

const getProfileLinkMap = (selectedContributor?: Contributor) => {
  return (
    selectedContributor?.profileLinks?.reduce<
      Partial<Record<ContributorProfileLinkType, string>>
    >((accumulator, profileLink) => {
      if (profileLink.url) {
        accumulator[profileLink.type] = profileLink.url;
      }

      return accumulator;
    }, {}) || {}
  );
};

const ContributorDetailsPage = () => {
  // STATE
  const dispatch = useAppDispatch();
  const { t } = useI18n();
  const { contributor, managersList, assignManagerModal, unassignManagerModal } =
    useAppSelector((state) => state.contributor);
  const { user: authUser } = useAppSelector((state) => state.auth);
  const hasRequestedContributor = useRef(false);
  const { contributorMembershipsList } = useAppSelector(
    (state) => state.contributorMembership,
  );

  const canAssignManagers = authUser?.permissions?.includes(
    PERMISSIONS.ASSIGN_CONTRIBUTOR_MANAGER,
  );

  const { memberContributorMembershipsColumns } = useMemberContributorMembershipsColumns();

  // FETCH MEMBERSHIPS
  const {
    fetchContributorMemberships,
    isFetching: membershipsIsFetching,
    isSuccess: membershipsIsSuccess,
    page: membershipsPage,
    size: membershipsSize,
    totalCount: membershipsTotalCount,
    totalPages: membershipsTotalPages,
    setPage: setMembershipsPage,
    setSize: setMembershipsSize,
  } = useFetchContributorMemberships();

  const {
    fetchManagers,
    isFetching: managersIsFetching,
  } = useFetchContributorManagers();

  useEffect(() => {
    if (contributor?.id) {
      fetchContributorMemberships({
        page: 0,
        size: 100,
        memberContributorId: contributor.id,
      });
    }
  }, [fetchContributorMemberships, contributor?.id]);

  // NAVIGATION
  const { id } = useParams<{ id: UUID }>();

  // FETCH CONTRIBUTOR
  const { getContributor, isFetching, data, isSuccess } = useGetContributor();

  useEffect(() => {
    if (!id) {
      toast.error(t("pages.contributors.toast.idMissing"));
      return;
    }

    hasRequestedContributor.current = true;
    getContributor({ id });
  }, [getContributor, id, t]);

  useEffect(() => {
    if (id && canAssignManagers && !assignManagerModal && !unassignManagerModal) {
      fetchManagers({ id });
    }
  }, [
    id,
    canAssignManagers,
    fetchManagers,
    assignManagerModal,
    unassignManagerModal,
  ]);

  const contributorDetails = useMemo(() => {
    if (contributor?.id === id) {
      return contributor;
    }

    const fetchedContributor = data?.data as Contributor | undefined;
    if (fetchedContributor?.id === id) {
      return fetchedContributor;
    }

    return undefined;
  }, [contributor, data?.data, id]);

  const canManage =
    Boolean(contributorDetails?.currentUserCanManage) ||
    Boolean(canAssignManagers);
  const canRequestVerification = Boolean(
    canManage &&
      contributorDetails &&
      [
        ContributorVerificationStatus.PENDING,
        ContributorVerificationStatus.NOT_VERIFIED,
        ContributorVerificationStatus.NEEDS_INFO,
        ContributorVerificationStatus.REJECTED,
      ].includes(contributorDetails.verificationStatus),
  );
  const [requestModal, setRequestModal] = useState(false);
  const {
    data: verificationData,
    refetch: refetchVerification,
  } = useFetchContributorVerificationRequestsQuery(id as string, {
    skip: !id || !canManage,
    refetchOnMountOrArgChange: true,
  });
  const verificationRequests = verificationData?.data ?? [];
  const latestRequest = verificationRequests[0];

  const profileLinksMap = useMemo(
    () => getProfileLinkMap(contributorDetails),
    [contributorDetails],
  );

  const details = useMemo<FieldConfig[]>(() => {
    const field = (key: string, valueText?: string): FieldConfig => ({
      keyText: key,
      label: t(`pages.contributors.field.${key}`),
      valueText,
    });
    const c = contributorDetails;

    return [
      field("displayName", c?.displayName),
      field("fullName", c?.name),
      field(
        "type",
        c?.type
          ? t(`pages.contributors.type.${c.type.toLowerCase()}`)
          : undefined,
      ),
      field(
        "status",
        c?.status ? t(`status.${c.status.toLowerCase()}`) : undefined,
      ),
      field("email", c?.email),
      field("phone", formatPhone(c?.phoneNumber)),
      field("country", c?.country ? getCountryName(c.country) : undefined),
      field(
        "gender",
        c?.gender && ["M", "F"].includes(c.gender)
          ? t(`pages.contributors.gender.${c.gender.toLowerCase()}`)
          : c?.gender,
      ),
      field(
        "dateOfBirth",
        c?.dateOfBirth ? formatDate(c.dateOfBirth, "D MMM YYYY") : undefined,
      ),
    ];
  }, [contributorDetails, t]);

  const socialProfiles = useMemo<FieldConfig[]>(
    () =>
      socialProfileFields.map((field) => ({
        keyText: field.name,
        label:
          field.type === ContributorProfileLinkType.WEBSITE
            ? t("pages.contributors.field.website")
            : field.label,
        valueText: profileLinksMap[field.type],
      })),
    [profileLinksMap, t],
  );

  const storeProfiles = useMemo<FieldConfig[]>(
    () =>
      storeProfileFields.map((field) => ({
        keyText: field.name,
        label: field.label,
        valueText: profileLinksMap[field.type],
      })),
    [profileLinksMap],
  );

  const hasFetchedContributor =
    isSuccess || (!isFetching && hasRequestedContributor.current);
  const isNotFound = !id || (hasFetchedContributor && !contributorDetails);

  const name = getContributorName(contributorDetails);
  const isGroup = Boolean(
    contributorDetails?.type &&
      GROUP_CONTRIBUTOR_TYPES.includes(
        contributorDetails.type as ContributorType,
      ),
  );

  const emptyNote = (text: ReactNode) => (
    <p className="rounded-md bg-(--surface) px-3 py-2.5 type-body text-(--muted)">
      {text}
    </p>
  );

  const renderProfileSection = (
    title: string,
    fields: FieldConfig[],
    emptyState: string,
  ) => {
    const filled = fields.filter((field) => field.valueText);

    return (
      <SectionCard title={title}>
        {isFetching || filled.length > 0 ? (
          <KeyValueList>
            {(isFetching ? fields : filled).map((field) => (
              <KeyValuePair
                key={field.keyText}
                keyText={field.keyText}
                label={field.label}
                valueText={field.valueText}
                isLoading={isFetching}
              />
            ))}
          </KeyValueList>
        ) : (
          emptyNote(emptyState)
        )}
      </SectionCard>
    );
  };

  return (
    <UserLayout
      breadcrumb={[
        { label: t("nav.contributors"), to: "/contributors" },
        { label: name || t("pages.contributors.details.fallbackTitle") },
      ]}
    >
      {isNotFound ? (
        <>
          <PageHeader title={t("pages.contributors.details.notFound.title")} />
          <SectionCard bodyClassName="flex flex-col items-center gap-4 py-6 text-center">
            <p className="type-body text-(--muted)">
              {t("pages.contributors.details.notFound.body")}
            </p>
            <Button route="/contributors">
              {t("pages.contributors.details.notFound.back")}
            </Button>
          </SectionCard>
        </>
      ) : (
        <>
          <PageHeader
            title={name || t("pages.contributors.details.fallbackTitle")}
            isLoading={isFetching && !name}
            description={t("pages.contributors.details.description")}
            meta={
              contributorDetails?.verificationStatus ? (
                <StatusBadge status={contributorDetails.verificationStatus} />
              ) : undefined
            }
            action={
              canManage ? (
                <>
                  <Button
                    icon={LuSquarePen}
                    primary={!canRequestVerification}
                    route={`/contributors/${id}/update`}
                  >
                    {t("pages.contributors.action.edit")}
                  </Button>
                  {canRequestVerification && (
                    <Button
                      icon={LuBadgeCheck}
                      primary
                      onClick={(event) => {
                        event.preventDefault();
                        setRequestModal(true);
                      }}
                    >
                      {t(
                        latestRequest
                          ? "pages.verification.request.again"
                          : "pages.contributors.details.requestVerification",
                      )}
                    </Button>
                  )}
                </>
              ) : undefined
            }
          />
          <div className="flex w-full flex-col gap-4">
            <SectionCard title={t("pages.contributors.details.section.profile")}>
              <KeyValueList>
                {details.map((field) => (
                  <KeyValuePair
                    key={field.keyText}
                    keyText={field.keyText}
                    label={field.label}
                    valueText={field.valueText}
                    isLoading={isFetching}
                  />
                ))}
              </KeyValueList>
            </SectionCard>

            {canManage && verificationRequests.length > 0 && (
              <SectionCard
                title={t("pages.verification.history.title")}
                description={t("pages.verification.history.description")}
              >
                <VerificationHistory requests={verificationRequests} />
              </SectionCard>
            )}

            {renderProfileSection(
              t("pages.contributors.details.section.social"),
              socialProfiles,
              t("pages.contributors.details.social.empty"),
            )}

            {renderProfileSection(
              t("pages.contributors.details.section.stores"),
              storeProfiles,
              t("pages.contributors.details.stores.empty"),
            )}

            {isGroup && canManage && (
              <SectionCard
                title={t("pages.contributors.details.section.members")}
                description={t("pages.contributors.details.members.description")}
                action={
                  <Button route={`/contributors/${id}/memberships`}>
                    {t("pages.contributors.action.members")}
                  </Button>
                }
                bodyClassName="hidden"
              >
                {null}
              </SectionCard>
            )}

            {canAssignManagers && (
              <SectionCard
                title={t("pages.contributors.details.section.managers")}
                description={t(
                  "pages.contributors.details.managers.description",
                )}
                action={
                  <Button
                    icon={LuPlus}
                    onClick={(e) => {
                      e.preventDefault();
                      dispatch(setAssignManagerModal(true));
                    }}
                  >
                    {t("pages.contributors.details.managers.assign")}
                  </Button>
                }
              >
                {managersIsFetching ? (
                  <p className="type-body text-(--muted)">
                    {t("pages.contributors.details.managers.loading")}
                  </p>
                ) : managersList.length === 0 ? (
                  emptyNote(t("pages.contributors.details.managers.empty"))
                ) : (
                  <ul className="m-0 flex list-none flex-col divide-y divide-(--line) p-0">
                    {managersList.map((manager) => (
                      <li
                        key={manager.id}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate type-body text-(--ink)">
                            {manager.user?.name || t("common.user")}
                          </p>
                          <p className="truncate type-meta">
                            {[
                              manager.user?.email,
                              manager.createdAt
                                ? t(
                                    "pages.contributors.details.managers.assigned",
                                    {
                                      date: formatDate(
                                        manager.createdAt,
                                        "D MMM YYYY",
                                      ),
                                    },
                                  )
                                : undefined,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.preventDefault();
                            dispatch(setSelectedManager(manager));
                            dispatch(setUnassignManagerModal(true));
                          }}
                        >
                          {t("pages.contributors.details.managers.remove")}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            )}

            {membershipsIsSuccess && contributorMembershipsList.length > 0 && (
              <SectionCard
                variant="open"
                title={t("pages.contributors.details.section.groups")}
                description={t("pages.contributors.details.groups.description")}
                className="mt-4"
              >
                <Table
                  data={contributorMembershipsList}
                  columns={memberContributorMembershipsColumns}
                  isLoading={membershipsIsFetching}
                  page={membershipsPage}
                  size={membershipsSize}
                  totalCount={membershipsTotalCount}
                  totalPages={membershipsTotalPages}
                  setPage={setMembershipsPage}
                  setSize={setMembershipsSize}
                />
              </SectionCard>
            )}
          </div>
        </>
      )}
      <AssignContributorManager />
      <UnassignContributorManager />
      <RequestVerification
        isOpen={requestModal}
        onClose={() => setRequestModal(false)}
        onRequested={() => {
          if (id) getContributor({ id });
          refetchVerification();
        }}
        contributorId={id}
        contributorName={name || t("pages.contributors.thisContributor")}
        defaultLinks={(contributorDetails?.profileLinks ?? []).flatMap((link) => (link.url && isHttpUrl(link.url) ? [link.url] : []))}
        reviewerNote={latestRequest?.status === "NEEDS_INFO" ? latestRequest.reasonNote : undefined}
      />
    </UserLayout>
  );
};

export default ContributorDetailsPage;
