import { ReleaseChange } from '@/types/models/release.types';
import type { AccountDeletion } from '@/types/models/account.types';
import { MySplit, SplitSheet } from '@/types/models/split.types';
import { Payout, StaffPayout } from '@/types/models/payout.types';
import { Earnings, EarningsEntry } from '@/types/models/earnings.types';
import {
  ReportListResponse,
  ReportPartnersResponse,
  ReportResponse,
  UnmatchedLinesResponse,
} from '@/types/models/report.types';
import type { CatalogueTrack, LyricsState } from '@/types/models/catalogueTrack.types';
import type { Notification, NotificationSetting } from '@/types/models/notification.types';
import type { SecurityEvent, SecurityEventKind } from '@/types/models/securityEvent.types';
import { ReleaseHistoryStep, ReleaseReview } from "@/types/models/releaseReview.types";
import {
  VerificationQueueRow,
  VerificationReasons,
  VerificationRequest,
  VerificationRequestDetail,
  VerificationRequestStatus,
} from "@/types/models/verification.types";
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { authorizedFetch } from "./authorizedFetch";
import { API_URL } from "@/constants/environments.constants";
import { UUID } from "@/types/common.types";
import { DashboardSummaryResponse } from "@/types/models/dashboard.types";
import type { TwoStepStatus, User, UserRoleSummary, UserSession } from "@/types/models/user.types";
import type {
  RosterArtist,
  WorkspaceDetail,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceSummary,
} from "@/types/models/workspace.types";
import type { PermissionArea } from "@/types/models/role.types";
import type {
  DeliveryDetailResponse,
  DeliveryIssuesResponse,
  DeliveryListResponse,
  DeliveryPartnersResponse,
  DeliverySummaryResponse,
  ReleaseDeliveryResponse,
  StoreRoutesResponse,
  TakedownRequestsResponse,
} from "@/types/models/delivery.types";

export const apiQuerySlice = createApi({
  reducerPath: "apiQuery",
  baseQuery: fetchBaseQuery({
    baseUrl: API_URL,
    fetchFn: authorizedFetch,
  }),
  endpoints: (builder) => {
    return {
      /** Who is signed in, their roles and what those allow right now. */
      fetchMfa: builder.query<{ data: TwoStepStatus & { recoveryCodesLeft: number } }, void>({
        query: () => "/auth/mfa",
      }),

      fetchAccountDeletion: builder.query<{ data: AccountDeletion }, void>({
        query: () => "/account/deletion",
      }),

      fetchSessions: builder.query<{ data: UserSession[] }, void>({
        query: () => "/auth/sessions",
      }),

      getMe: builder.query<
        {
          data: {
            user: User;
            roles: UserRoleSummary[];
            permissions: string[];
            workspaces: WorkspaceSummary[];
          };
        },
        void
      >({
        query: () => ({ url: "/auth/me", method: "GET" }),
      }),

      /** The verifiers' queue: asks to verify a contributor, by status. */
      fetchVerificationQueue: builder.query<
        { data: { rows: VerificationQueueRow[]; totalCount: number; totalPages: number } },
        { page: number; size: number; status: VerificationRequestStatus }
      >({
        query: (params) => ({ url: "/verification-requests", method: "GET", params }),
      }),

      getVerificationRequest: builder.query<{ data: VerificationRequestDetail }, string>({
        query: (id) => ({ url: `/verification-requests/${id}`, method: "GET" }),
      }),

      getVerificationReasons: builder.query<{ data: VerificationReasons }, void>({
        query: () => ({ url: "/verification-requests/reasons", method: "GET" }),
      }),

      /** Every ask made for one contributor, newest first. */
      fetchContributorVerificationRequests: builder.query<{ data: VerificationRequest[] }, string>({
        query: (id) => ({ url: `/contributors/${id}/verification-requests`, method: "GET" }),
      }),

      /** Every permission, grouped the way the role editor shows them. */
      fetchPermissionAreas: builder.query<{ data: PermissionArea[] }, void>({
        query: () => ({ url: "/permissions", method: "GET" }),
      }),

      getDashboardSummary: builder.query<DashboardSummaryResponse, { artistId?: string }>({
        query: ({ artistId }) => ({
          url: "/dashboard/summary",
          method: "GET",
          params: artistId ? { artistId } : {},
        }),
      }),

      getWorkspace: builder.query<{ data: WorkspaceDetail }, { id: string }>({
        query: ({ id }) => ({ url: `/workspaces/${id}`, method: "GET" }),
      }),

      fetchWorkspaceMembers: builder.query<
        { data: { members: WorkspaceMember[]; invitations: WorkspaceInvitation[] } },
        { id: string }
      >({
        query: ({ id }) => ({ url: `/workspaces/${id}/members`, method: "GET" }),
      }),

      fetchWorkspaceRoster: builder.query<{ data: RosterArtist[] }, { id: string }>({
        query: ({ id }) => ({ url: `/workspaces/${id}/roster`, method: "GET" }),
      }),

      // LIST LABELS
      fetchLabels: builder.query({
        query: ({
          size,
          page,
          searchKey,
        }: {
          size: number;
          page: number;
          searchKey?: string;
        }) => ({
          url: "/labels",
          method: "GET",
          params: {
            size,
            page,
            ...(searchKey ? { searchKey } : {}),
          },
        }),
      }),

      fetchInvitations: builder.query({
        query: ({
          size,
          page,
          status,
        }: {
          size: number;
          page: number;
          status?: string;
        }) => ({
          url: "/auth/invitations",
          method: "GET",
          params: {
            size,
            page,
            ...(status ? { status } : {}),
          },
        }),
      }),

      fetchUsers: builder.query({
        query: ({
          size,
          page,
          searchKey,
        }: {
          size: number;
          page: number;
          searchKey?: string;
        }) => ({
          url: "/users",
          method: "GET",
          params: {
            size,
            page,
            ...(searchKey ? { searchKey } : {}),
          },
        }),
      }),

      fetchUserById: builder.query({
        query: ({ id }: { id: string }) => ({
          url: `/users/${id}`,
          method: "GET",
        }),
      }),

      fetchRoles: builder.query({
        query: ({
          size,
          page,
          ...filters
        }: {
          size: number;
          page: number;
          [key: string]: string | number | undefined;
        }) => ({
          url: "/roles",
          method: "GET",
          params: {
            size,
            page,
            ...Object.fromEntries(
              Object.entries(filters).filter(([, value]) => value !== undefined)
            ),
          },
        }),
      }),

      fetchAuditLogs: builder.query({
        query: ({
          size,
          page,
          ...filters
        }: {
          size: number;
          page: number;
          [key: string]: string | number | undefined;
        }) => ({
          url: "/audit-logs",
          method: "GET",
          params: {
            size,
            page,
            ...Object.fromEntries(
              Object.entries(filters).filter(([, value]) => value !== undefined)
            ),
          },
        }),
      }),

      fetchNotifications: builder.query<{ data: { rows: Notification[]; unread: number } }, void>({
        query: () => ({ url: "/notifications", method: "GET" }),
      }),

      fetchNotificationSettings: builder.query<{ data: NotificationSetting[] }, void>({
        query: () => ({ url: "/notifications/settings", method: "GET" }),
      }),

      fetchSecurityEvents: builder.query<
        { data: { rows: SecurityEvent[]; totalCount: number; totalPages: number } },
        { page: number; size: number; kind?: SecurityEventKind; from?: string; to?: string }
      >({
        query: (params) => ({ url: "/security-events", method: "GET", params }),
      }),

      fetchRoleById: builder.query({
        query: ({ id }: { id: string }) => ({
          url: `/roles/${id}`,
          method: "GET",
        }),
      }),

      // FETCH GENRES
      fetchGenres: builder.query({
        query: ({ parentId }: { parentId?: string } = {}) => ({
          url: '/genres',
          method: 'GET',
          params: {
            ...(parentId ? { parentId } : {}),
          },
        }),
      }),

      // FETCH RELEASES
      fetchReleases: builder.query({
        query: ({
          size,
          page,
          status,
          digitalReleaseDateFrom,
          digitalReleaseDateTo,
          searchKey,
          artistId,
        }) => {
          return {
            url: "/releases",
            method: "GET",
            params: {
              size,
              page,
              status,
              digitalReleaseDateFrom,
              digitalReleaseDateTo,
              searchKey,
              ...(artistId && { artistId }),
            },
          };
        },
      }),

      // FETCH RELEASE REVIEW QUEUE
      /** Who holds a review, its checklist and the reasons to send it back. */
      getReleaseReview: builder.query<{ data: ReleaseReview }, string>({
        query: (id) => ({ url: `/releases/${id}/review`, method: "GET" }),
      }),

      getReleaseChanges: builder.query<
        { data: { release: { id: string; title: string }; changes: ReleaseChange[] } },
        string
      >({
        query: (id) => ({ url: `/releases/${id}/revision`, method: "GET" }),
      }),

      getReleaseHistory: builder.query<{ data: ReleaseHistoryStep[] }, string>({
        query: (id) => ({ url: `/releases/${id}/history`, method: "GET" }),
      }),

      fetchReleaseReviewQueue: builder.query({
        query: ({
          size,
          page,
          status,
        }: {
          size: number;
          page: number;
          status?: string;
        }) => {
          return {
            url: "/releases/review/queue",
            method: "GET",
            params: {
              size,
              page,
              ...(status ? { status } : {}),
            },
          };
        },
      }),

      // FETCH RELEASE GENRES
      fetchReleaseGenres: builder.query({
        query: ({ id }: { id: string }) => ({
          url: `/releases/${id}/genres`,
          method: 'GET',
        }),
      }),

      // GET RELEASE
      getReleaseReadiness: builder.query({
        query: ({ id }: { id: string }) => `/releases/${id}/readiness`,
      }),

      getRelease: builder.query({
        query: ({ id }) => `/releases/${id}`,
      }),



      // FETCH CONTRIBUTORS
      fetchContributors: builder.query({
        query: ({
          page,
          size,
          type,
          searchKey,
          searchName,
          verificationStatus,
          includeShared,
        }: {
          page: number;
          size: number;
          type?: string;
          searchKey?: string;
          searchName?: string;
          verificationStatus?: string;
          /** Also verified contributors of other workspaces, found by name. */
          includeShared?: boolean;
        }) => {
          return {
            url: "/contributors",
            method: "GET",
            params: {
              page,
              size,
              ...(type && { type }),
              ...(searchKey && { searchKey }),
              ...(searchName && { searchName }),
              ...(verificationStatus && { verificationStatus }),
              ...(includeShared && { includeShared }),
            },
          };
        },
      }),

      // GET CONTRIBUTOR
      getContributor: builder.query({
        query: ({ id }) => `/contributors/${id}`,
      }),

      // LIST CONTRIBUTOR MANAGERS (admin)
      fetchContributorManagers: builder.query({
        query: ({ id }: { id: string }) => ({
          url: `/contributors/${id}/managers`,
          method: "GET",
        }),
      }),

      // FETCH CONTRIBUTOR MEMBERSHIPS
      fetchContributorMemberships: builder.query({
        query: ({
          page,
          size,
          parentContributorId,
          memberContributorId,
        }: {
          page: number;
          size: number;
          parentContributorId?: UUID;
          memberContributorId?: UUID;
        }) => {
          return {
            url: "/contributor-memberships",
            method: "GET",
            params: {
              page,
              size,
              parentContributorId,
              memberContributorId,
            },
          };
        },
      }),

      // FETCH TRACKS
      fetchTrackCatalogue: builder.query<
        { data: { rows: CatalogueTrack[]; totalCount: number; totalPages: number } },
        { page: number; size: number; searchKey?: string; lyrics?: LyricsState }
      >({
        query: (params) => ({ url: "/tracks/catalogue", method: "GET", params }),
      }),

      fetchTracks: builder.query({
        query: ({ releaseId, page, size }) => {
          return {
            url: "/tracks",
            method: "GET",
            params: {
              releaseId,
              page,
              size,
            },
          };
        },
      }),

      /** A link to listen to one file, good for 10 minutes. Never reused. */
      getAudioLink: builder.query<
        { data: { path: string; expiresAt: string } },
        { trackId: string; audioFileId: string }
      >({
        query: ({ trackId, audioFileId }) => `/tracks/${trackId}/audio/${audioFileId}/url`,
        keepUnusedDataFor: 0,
      }),

      // GET TRACK
      getTrack: builder.query({
        query: ({ id }) => `/tracks/${id}`,
      }),

      fetchReleaseDeals: builder.query({
        query: ({ releaseId }: { releaseId: string }) =>
          `/releases/${releaseId}/deals`,
      }),

      fetchTrackRightsControllers: builder.query({
        query: ({ trackId }: { trackId: string }) =>
          `/tracks/${trackId}/rights-controllers`,
      }),

      // FETCH TRACK CONTRIBUTORS
      fetchTrackContributors: builder.query({
        query: ({ trackId }: { trackId: string }) => {
          return {
            url: "/track-contributors",
            method: "GET",
            params: {
              trackId,
            },
          };
        },
      }),


      // FETCH STORES (optional isActive for wizard pickers)
      fetchStores: builder.query({
        query: (params?: { isActive?: boolean }) => ({
          url: '/stores',
          method: 'GET',
          params:
            params?.isActive === undefined
              ? undefined
              : { isActive: String(params.isActive) },
        }),
      }),

      getStore: builder.query({
        query: ({ id }: { id: string }) => ({
          url: `/stores/${id}`,
          method: 'GET',
        }),
      }),

      getLabel: builder.query({
        query: ({ id }: { id: string }) => ({
          url: `/labels/${id}`,
          method: "GET",
        }),
      }),

      // DELIVERY
      fetchDeliveries: builder.query<
        DeliveryListResponse,
        { page: number; size: number; status?: string; type?: string; releaseId?: string }
      >({
        query: ({ page, size, status, type, releaseId }) => ({
          url: '/deliveries',
          method: 'GET',
          params: {
            page,
            size,
            ...(status ? { status } : {}),
            ...(type ? { type } : {}),
            ...(releaseId ? { releaseId } : {}),
          },
        }),
      }),

      getDeliverySummary: builder.query<DeliverySummaryResponse, void>({
        query: () => ({ url: '/deliveries/summary', method: 'GET' }),
      }),

      fetchTakedownRequests: builder.query<TakedownRequestsResponse, void>({
        query: () => ({ url: '/deliveries/takedown-requests', method: 'GET' }),
      }),

      getDelivery: builder.query<DeliveryDetailResponse, { id: string }>({
        query: ({ id }) => ({ url: `/deliveries/${id}`, method: 'GET' }),
      }),

      getReleaseDelivery: builder.query<ReleaseDeliveryResponse, { releaseId: string }>({
        query: ({ releaseId }) => ({
          url: `/releases/${releaseId}/delivery`,
          method: 'GET',
        }),
      }),

      getReleaseDeliveryBlockers: builder.query<DeliveryIssuesResponse, { releaseId: string }>({
        query: ({ releaseId }) => ({
          url: `/releases/${releaseId}/delivery/blockers`,
          method: 'GET',
        }),
      }),

      fetchDeliveryPartners: builder.query<DeliveryPartnersResponse, void>({
        query: () => ({ url: '/delivery-partners', method: 'GET' }),
      }),

      fetchTrackSplits: builder.query<{ data: SplitSheet[] }, string>({
        query: (trackId) => ({ url: `/tracks/${trackId}/splits`, method: 'GET' }),
      }),

      fetchMySplits: builder.query<{ data: MySplit[] }, void>({
        query: () => ({ url: '/splits', method: 'GET' }),
      }),

      fetchWorkspacePayouts: builder.query<{ data: { isOpen: boolean; payouts: Payout[] } }, string>({
        query: (id) => ({ url: `/workspaces/${id}/payouts`, method: 'GET' }),
      }),

      fetchPayouts: builder.query<
        { data: { isOpen: boolean; rows: StaffPayout[]; totalCount: number; totalPages: number } },
        { page: number; size: number; status?: string }
      >({
        query: (params) => ({ url: '/payouts', method: 'GET', params }),
      }),

      getEarnings: builder.query<{ data: Earnings }, string>({
        query: (id) => ({ url: `/workspaces/${id}/earnings`, method: 'GET' }),
      }),

      fetchEarningsHistory: builder.query<
        { data: { rows: EarningsEntry[]; totalCount: number; totalPages: number } },
        { id: string; page: number; size: number }
      >({
        query: ({ id, ...params }) => ({ url: `/workspaces/${id}/earnings/history`, method: 'GET', params }),
      }),

      fetchReports: builder.query<ReportListResponse, { page: number; size: number }>({
        query: (params) => ({ url: '/reports', method: 'GET', params }),
      }),

      getReport: builder.query<ReportResponse, string>({
        query: (id) => ({ url: `/reports/${id}`, method: 'GET' }),
      }),

      fetchUnmatchedLines: builder.query<
        UnmatchedLinesResponse,
        { id: string; page: number; size: number }
      >({
        query: ({ id, ...params }) => ({ url: `/reports/${id}/unmatched`, method: 'GET', params }),
      }),

      fetchReportPartners: builder.query<ReportPartnersResponse, void>({
        query: () => ({ url: '/reports/partners', method: 'GET' }),
      }),

      fetchStoreRoutes: builder.query<StoreRoutesResponse, void>({
        query: () => ({ url: '/store-routes', method: 'GET' }),
      }),

      // FETCH RELEASE STORES
      fetchReleaseStores: builder.query({
        query: ({ releaseId }: { releaseId: string }) => ({
          url: `/releases/${releaseId}/stores`,
          method: 'GET',
        }),
      }),

      fetchReleaseLabels: builder.query({
        query: ({ releaseId }: { releaseId: string }) => ({
          url: `/releases/${releaseId}/labels`,
          method: "GET",
        }),
      }),

      fetchRelatedReleases: builder.query({
        query: ({ releaseId }: { releaseId: string }) => ({
          url: `/releases/${releaseId}/related-releases`,
          method: "GET",
        }),
      }),

      fetchReleaseTerritoryDetails: builder.query({
        query: ({ releaseId }: { releaseId: string }) => ({
          url: `/releases/${releaseId}/territory-details`,
          method: "GET",
        }),
      }),
      // FETCH RELEASE CONTRIBUTORS
      fetchReleaseContributors: builder.query({
        query: ({ releaseId }: { releaseId: string }) => {
          return {
            url: "/release-contributors",
            method: "GET",
            params: {
              releaseId,
            },
          };
        },
      }),

      // FETCH LYRICS
      fetchLyrics: builder.query({
        query: ({ trackId, size = 100, page = 0 }: { trackId?: string; size?: number; page?: number }) => {
          return {
            url: "/lyrics",
            method: "GET",
            params: {
              trackId,
              size,
              page,
            },
          };
        },
      }),

      // GET LYRICS
      getLyrics: builder.query({
        query: ({ id }: { id: string }) => `/lyrics/${id}`,
      }),
    };
  },
});

export const {
  useGetMeQuery,
  useFetchSessionsQuery,
  useFetchAccountDeletionQuery,
  useFetchMfaQuery,
  useGetReleaseReviewQuery,
  useGetReleaseChangesQuery,
  useGetReleaseHistoryQuery,
  useGetReleaseReadinessQuery,
  useFetchVerificationQueueQuery,
  useGetVerificationRequestQuery,
  useGetVerificationReasonsQuery,
  useFetchContributorVerificationRequestsQuery,
  useFetchPermissionAreasQuery,
  useGetDashboardSummaryQuery,
  useGetWorkspaceQuery,
  useFetchWorkspaceMembersQuery,
  useFetchWorkspaceRosterQuery,
  useLazyFetchInvitationsQuery,
  useFetchUsersQuery,
  useLazyFetchUsersQuery,
  useLazyFetchUserByIdQuery,
  useFetchLabelsQuery,
  useLazyFetchLabelsQuery,
  useLazyFetchGenresQuery,
  useFetchReleasesQuery,
  useLazyFetchReleasesQuery,
  useLazyFetchReleaseReviewQueueQuery,
  useLazyFetchReleaseGenresQuery,
  useLazyGetReleaseQuery,
  useLazyGetReleaseReadinessQuery,
  useLazyGetContributorQuery,
  useFetchContributorsQuery,
  useLazyFetchContributorsQuery,
  useLazyFetchContributorManagersQuery,
  useLazyFetchContributorMembershipsQuery,
  useFetchTrackCatalogueQuery,
  useLazyFetchTracksQuery,
  useLazyGetAudioLinkQuery,
  useLazyGetTrackQuery,
  useLazyFetchReleaseDealsQuery,
  useLazyFetchTrackRightsControllersQuery,
  useLazyFetchTrackContributorsQuery,
  useLazyFetchReleaseContributorsQuery,
  useLazyFetchStoresQuery,
  useLazyGetStoreQuery,
  useGetLabelQuery,
  useLazyGetLabelQuery,
  useLazyFetchReleaseStoresQuery,
  useLazyFetchReleaseLabelsQuery,
  useLazyFetchRelatedReleasesQuery,
  useLazyFetchReleaseTerritoryDetailsQuery,
  useLazyFetchLyricsQuery,
  useLazyGetLyricsQuery,
  useLazyFetchRolesQuery,
  useLazyFetchRoleByIdQuery,
  useFetchAuditLogsQuery,
  useFetchNotificationsQuery,
  useFetchNotificationSettingsQuery,
  useFetchSecurityEventsQuery,
  useFetchDeliveriesQuery,
  useGetDeliverySummaryQuery,
  useFetchTakedownRequestsQuery,
  useGetDeliveryQuery,
  useGetReleaseDeliveryQuery,
  useGetReleaseDeliveryBlockersQuery,
  useFetchDeliveryPartnersQuery,
  useFetchTrackSplitsQuery,
  useFetchMySplitsQuery,
  useFetchWorkspacePayoutsQuery,
  useFetchPayoutsQuery,
  useGetEarningsQuery,
  useFetchEarningsHistoryQuery,
  useFetchReportsQuery,
  useGetReportQuery,
  useFetchUnmatchedLinesQuery,
  useFetchReportPartnersQuery,
  useFetchStoreRoutesQuery,
} = apiQuerySlice;
export default apiQuerySlice;
