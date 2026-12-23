import type { AccountDeletion } from '@/types/models/account.types';
import { PayoutDecision } from '@/types/models/payout.types';
import { MySplit, SplitProposal, SplitSheet } from '@/types/models/split.types';
import { ReportResponse } from '@/types/models/report.types';
import type { NotificationSetting } from '@/types/models/notification.types';
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { authorizedFetch } from "./authorizedFetch";
import { API_URL } from "@/constants/environments.constants";
import type {
  CreateContributorPayload,
  CreateContributorMembershipPayload,
  UpdateContributorPayload,
} from "@/types/models/contributor.types";
import type {
  CreateDealPayload,
  UpdateDealPayload,
} from "@/types/models/deal.types";
import type {
  CreateTrackRightsControllerPayload,
  UpdateTrackRightsControllerPayload,
} from "@/types/models/trackRightsController.types";
import type { LabelPayload } from "@/types/models/label.types";
import type {
  CreateReleaseLabelPayload,
  UpdateReleaseLabelPayload,
} from "@/types/models/releaseLabel.types";
import type { RelatedReleasePayload } from "@/types/models/relatedRelease.types";
import type { ReleaseTerritoryDetailPayload } from "@/types/models/releaseTerritoryDetail.types";
import type { UpdateStorePayload } from "@/types/models/store.types";
import type {
  RecordDeliveryStatusPayload,
  CreatePartnerPayload,
  UpdatePartnerPayload,
} from "@/types/models/delivery.types";
import type {
  AddMemberOutcome,
  WorkspaceDetail,
  WorkspaceRole,
  WorkspaceType,
} from "@/types/models/workspace.types";
import type { User } from "@/types/models/user.types";
import type { SaveReleasePayload } from "@/types/models/release.types";

export const apiMutationSlice = createApi({
  reducerPath: "apiMutation",
  baseQuery: fetchBaseQuery({
    baseUrl: API_URL,
    fetchFn: authorizedFetch,
  }),
  endpoints: (builder) => {
    return {
      login: builder.mutation({
        query: ({ email, password }) => ({
          url: "/auth/login",
          method: "POST",
          body: { email, password },
        }),
      }),

      loginWithCode: builder.mutation<
        { data: { accessToken: string; user: User } },
        { challenge: string; code: string }
      >({
        query: (body) => ({ url: "/auth/login/code", method: "POST", body }),
      }),

      startMfa: builder.mutation<
        { data: { key: string; address: string } },
        { currentPassword: string }
      >({
        query: (body) => ({ url: "/auth/mfa/setup", method: "POST", body }),
      }),

      confirmMfa: builder.mutation<{ data: { recoveryCodes: string[] } }, { code: string }>({
        query: (body) => ({ url: "/auth/mfa/confirm", method: "POST", body }),
      }),

      stopMfa: builder.mutation<{ message: string }, { currentPassword: string; code: string }>({
        query: (body) => ({ url: "/auth/mfa/disable", method: "POST", body }),
      }),

      renewRecoveryCodes: builder.mutation<{ data: { recoveryCodes: string[] } }, { code: string }>({
        query: (body) => ({ url: "/auth/mfa/recovery-codes", method: "POST", body }),
      }),

      exportAccount: builder.mutation<{ data: object }, { currentPassword: string; code?: string }>({
        query: (body) => ({ url: "/account/export", method: "POST", body }),
      }),

      requestAccountDeletion: builder.mutation<{ data: AccountDeletion }, { currentPassword: string; code: string }>({
        query: (body) => ({ url: "/account/deletion", method: "POST", body }),
      }),

      cancelAccountDeletion: builder.mutation<{ data: AccountDeletion }, void>({
        query: () => ({ url: "/account/deletion", method: "DELETE" }),
      }),

      resetUserMfa: builder.mutation<{ message: string }, { id: string }>({
        query: ({ id }) => ({ url: `/users/${id}/mfa`, method: "DELETE" }),
      }),

      register: builder.mutation({
        query: ({ name, email, phoneNumber, password }) => ({
          url: "/auth/register",
          method: "POST",
          body: { name, email, phoneNumber, password },
        }),
      }),

      createInvitation: builder.mutation({
        query: ({ email }) => ({
          url: "/auth/invitations",
          method: "POST",
          body: { email },
        }),
      }),

      requestInvitation: builder.mutation({
        query: ({ name, email, phoneNumber }) => ({
          url: "/auth/invitations/request",
          method: "POST",
          body: { name, email, phoneNumber },
        }),
      }),

      createBulkInvitations: builder.mutation({
        query: (body: { emails: string[] }) => ({
          url: "/auth/invitations/bulk",
          method: "POST",
          body,
        }),
      }),

      revokeInvitation: builder.mutation({
        query: (id: string) => ({
          url: `/auth/invitations/${id}/revoke`,
          method: "POST",
        }),
      }),

      approveInvitation: builder.mutation({
        query: (id: string) => ({
          url: `/auth/invitations/${id}/approve`,
          method: "POST",
        }),
      }),

      validateInvitationToken: builder.query({
        query: ({ token }) => ({
          url: "/auth/invitations/check",
          method: "POST",
          body: { token },
        }),
      }),

      completeInvitation: builder.mutation({
        query: ({ token, password, name, phoneNumber }) => ({
          url: "/auth/invitations/complete",
          method: "POST",
          body: { token, password, name, phoneNumber },
        }),
      }),

      changePassword: builder.mutation<
        { message: string; data: { accessToken: string; user: User } },
        { currentPassword: string; newPassword: string }
      >({
        query: (body) => ({ url: "/auth/password", method: "POST", body }),
      }),

      endSession: builder.mutation<{ message: string }, { id: string }>({
        query: ({ id }) => ({ url: `/auth/sessions/${id}`, method: "DELETE" }),
      }),

      endOtherSessions: builder.mutation<{ message: string }, void>({
        query: () => ({ url: "/auth/sessions", method: "DELETE" }),
      }),

      /** Takes the time of the newest one shown; what came in later stays new. */
      markNotificationsRead: builder.mutation<void, string>({
        query: (until) => ({ url: "/notifications/read", method: "PUT", body: { until } }),
      }),

      setNotification: builder.mutation<{ data: NotificationSetting[] }, NotificationSetting>({
        query: (body) => ({ url: "/notifications/settings", method: "PUT", body }),
      }),
      updateProfile: builder.mutation({
        query: (body: {
          name: string;
          email: string;
          phoneNumber?: string;
          country?: string;
          currentPassword?: string;
        }) => ({
          url: "/auth/profile",
          method: "PATCH",
          body,
        }),
      }),

      requestContributorVerification: builder.mutation({
        query: ({ id, links, note, files }: { id: string; links: string[]; note?: string; files: File[] }) => {
          const body = new FormData();
          // With brackets, one link still arrives as a list.
          links.forEach((link) => body.append("links[]", link));
          if (note) body.append("note", note);
          files.forEach((file) => body.append("files", file));
          return { url: `/contributors/${id}/request-verification`, method: "POST", body };
        },
      }),

      claimVerificationRequest: builder.mutation({
        query: (id: string) => ({
          url: `/verification-requests/${id}/claim`,
          method: "POST",
        }),
      }),

      releaseVerificationRequest: builder.mutation({
        query: (id: string) => ({
          url: `/verification-requests/${id}/release`,
          method: "POST",
        }),
      }),

      decideVerificationRequest: builder.mutation({
        query: ({
          id,
          ...body
        }: {
          id: string;
          decision: "APPROVED" | "REJECTED" | "NEEDS_INFO";
          reasonCode: string;
          note?: string;
        }) => ({
          url: `/verification-requests/${id}/decision`,
          method: "POST",
          body,
        }),
      }),

      createRole: builder.mutation({
        query: (body: { name: string; description?: string; permissions?: string[] }) => ({
          url: "/roles",
          method: "POST",
          body,
        }),
      }),

      updateRole: builder.mutation({
        query: ({ id, body }: { id: string; body: { name?: string; description?: string | null } }) => ({
          url: `/roles/${id}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteRole: builder.mutation({
        query: (id: string) => ({
          url: `/roles/${id}`,
          method: "DELETE",
        }),
      }),

      /** Replaces the permissions a role grants. */
      setRolePermissions: builder.mutation({
        query: ({ id, permissions }: { id: string; permissions: string[] }) => ({
          url: `/roles/${id}/permissions`,
          method: "PUT",
          body: { permissions },
        }),
      }),

      /** Replaces the roles a user holds. */
      setUserRoles: builder.mutation({
        query: ({ id, roleIds }: { id: string; roleIds: string[] }) => ({
          url: `/users/${id}/roles`,
          method: "PUT",
          body: { roleIds },
        }),
      }),

      /** Deactivates or reactivates an account. */
      setUserStatus: builder.mutation({
        query: ({ id, status }: { id: string; status: "ACTIVE" | "INACTIVE" }) => ({
          url: `/users/${id}/status`,
          method: "PATCH",
          body: { status },
        }),
      }),

      requestPasswordReset: builder.mutation({
        query: ({ email }) => ({
          url: "/auth/password-reset/request",
          method: "POST",
          body: { email },
        }),
      }),

      validatePasswordResetToken: builder.mutation({
        query: ({ token }) => ({
          url: "/auth/password-reset/check",
          method: "POST",
          body: { token },
        }),
      }),

      confirmPasswordReset: builder.mutation({
        query: ({ token, password }) => ({
          url: "/auth/password-reset/confirm",
          method: "POST",
          body: { token, password },
        }),
      }),

      verifyEmail: builder.mutation<{ message: string }, { token: string }>({
        query: ({ token }) => ({
          url: "/auth/email/verify",
          method: "POST",
          body: { token },
        }),
      }),

      resendEmailVerification: builder.mutation<{ message: string }, void>({
        query: () => ({
          url: "/auth/email/resend",
          method: "POST",
        }),
      }),

      listLabels: builder.query({
        query: ({ size, page }) => ({
          url: "/labels",
          method: "GET",
          params: { size, page },
        }),
      }),

      createLabel: builder.mutation({
        query: (body: LabelPayload) => ({
          url: "/labels",
          method: "POST",
          body,
        }),
      }),

      updateLabel: builder.mutation({
        query: ({
          id,
          body,
        }: {
          id: string;
          body: Partial<LabelPayload>;
        }) => ({
          url: `/labels/${id}`,
          method: "PATCH",
          body,
        }),
      }),

      createGenre: builder.mutation({
        query: (body: { name: string; parentId?: string }) => ({
          url: '/genres',
          method: 'POST',
          body,
        }),
      }),

      // Nothing is required: the draft is made first and filled in afterwards.
      createWorkspace: builder.mutation<
        { data: WorkspaceDetail },
        { name: string; type: WorkspaceType }
      >({
        query: (body) => ({ url: "/workspaces", method: "POST", body }),
      }),

      updateWorkspace: builder.mutation<
        { data: WorkspaceDetail },
        {
          id: string;
          body: { name?: string; type?: WorkspaceType; defaultLabelId?: string | null; payoutCurrency?: string };
        }
      >({
        query: ({ id, body }) => ({ url: `/workspaces/${id}`, method: "PATCH", body }),
      }),

      addWorkspaceMember: builder.mutation<
        { data: { outcome: AddMemberOutcome } },
        { id: string; email: string; role: WorkspaceRole }
      >({
        query: ({ id, ...body }) => ({ url: `/workspaces/${id}/members`, method: "POST", body }),
      }),

      updateWorkspaceMember: builder.mutation<
        void,
        { id: string; userId: string; role: WorkspaceRole }
      >({
        query: ({ id, userId, role }) => ({
          url: `/workspaces/${id}/members/${userId}`,
          method: "PATCH",
          body: { role },
        }),
      }),

      removeWorkspaceMember: builder.mutation<void, { id: string; userId: string }>({
        query: ({ id, userId }) => ({
          url: `/workspaces/${id}/members/${userId}`,
          method: "DELETE",
        }),
      }),

      cancelWorkspaceInvitation: builder.mutation<void, { id: string; invitationId: string }>({
        query: ({ id, invitationId }) => ({
          url: `/workspaces/${id}/invitations/${invitationId}`,
          method: "DELETE",
        }),
      }),

      createRelease: builder.mutation({
        query: (body: { title?: string; type?: string; mainArtistId?: string } | void) => ({
          url: "/releases",
          method: "POST",
          body: body ?? {},
        }),
      }),

      // The wizard's one save: every field in the body, or nothing.
      saveRelease: builder.mutation({
        query: ({ id, body }: { id: string; body: SaveReleasePayload }) => ({
          url: `/releases/${id}`,
          method: "PATCH",
          body,
        }),
      }),

      // One track per file already uploaded to storage, in order.
      createTracksBulk: builder.mutation({
        query: ({
          releaseId,
          files,
        }: {
          releaseId: string;
          files: {
            secureUrl: string;
            publicId: string;
            bytes: number;
            originalFilename: string;
          }[];
        }) => ({
          url: `/releases/${releaseId}/tracks/bulk`,
          method: "POST",
          body: { files },
        }),
      }),

      deleteRelease: builder.mutation({
        query: ({ id }) => ({
          url: `/releases/${id}`,
          method: "DELETE",
        }),
      }),

      uploadReleaseCoverArt: builder.mutation({
        query: ({ id, formData }: { id: string; formData: FormData }) => ({
          url: `/releases/${id}/cover-art`,
          method: "POST",
          body: formData,
          formData: true,
        }),
      }),

      updateReleaseOverview: builder.mutation({
        query: ({
          id,
          body,
        }: {
          id: string;
          body: Record<string, unknown>;
        }) => ({
          url: `/releases/${id}/overview`,
          method: "PATCH",
          body,
        }),
      }),

      updateReleaseTerritories: builder.mutation({
        query: ({
          id,
          territories,
        }: {
          id: string;
          territories: string[];
        }) => ({
          url: `/releases/${id}/territories`,
          method: 'PATCH',
          body: { territories },
        }),
      }),

      upsertReleaseGenre: builder.mutation({
        query: ({ id, genreId, type }: { id: string; genreId: string; type: string }) => ({
          url: `/releases/${id}/genres`,
          method: 'POST',
          body: { genreId, type },
        }),
      }),

      deleteReleaseGenre: builder.mutation({
        query: ({ id, type }: { id: string; type: string }) => ({
          url: `/releases/${id}/genres`,
          method: 'DELETE',
          params: { type },
        }),
      }),


      createContributor: builder.mutation({
        query: (body: CreateContributorPayload) => ({
          url: "/contributors",
          method: "POST",
          body,
        }),
      }),

      updateContributor: builder.mutation({
        query: ({
          id,
          body,
        }: {
          id: string;
          body: UpdateContributorPayload;
        }) => ({
          url: `/contributors/${id}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteContributor: builder.mutation({
        query: ({ id }) => ({
          url: `/contributors/${id}`,
          method: "DELETE",
        }),
      }),

      assignContributorManager: builder.mutation({
        query: ({
          id,
          userId,
        }: {
          id: string;
          userId: string;
        }) => ({
          url: `/contributors/${id}/managers`,
          method: "POST",
          body: { userId },
        }),
      }),

      unassignContributorManager: builder.mutation({
        query: ({
          id,
          userId,
        }: {
          id: string;
          userId: string;
        }) => ({
          url: `/contributors/${id}/managers/${userId}`,
          method: "DELETE",
        }),
      }),

      createContributorMembership: builder.mutation({
        query: (body: CreateContributorMembershipPayload) => ({
          url: "/contributor-memberships",
          method: "POST",
          body,
        }),
      }),

      deleteContributorMembership: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/contributor-memberships/${id}`,
          method: "DELETE",
        }),
      }),

      createTrack: builder.mutation({
        query: ({ title, releaseId, titleVersion }) => ({
          url: "/tracks",
          method: "POST",
          body: { title, releaseId, titleVersion },
        }),
      }),

      updateTrack: builder.mutation({
        query: ({
          id,
          body,
        }: {
          id: string;
          body: Record<string, unknown>;
        }) => ({
          url: `/tracks/${id}`,
          method: "PATCH",
          body,
        }),
      }),

      reorderTracks: builder.mutation({
        query: ({
          releaseId,
          trackIds,
        }: {
          releaseId: string;
          trackIds: string[];
        }) => ({
          url: `/tracks/reorder`,
          method: "PATCH",
          body: { releaseId, trackIds },
        }),
      }),

      deleteTrackAudio: builder.mutation({
        query: ({ id, audioFileId }: { id: string; audioFileId: string }) => ({
          url: `/tracks/${id}/audio/${audioFileId}`,
          method: "DELETE",
        }),
      }),

      deleteTrack: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/tracks/${id}`,
          method: "DELETE",
        }),
      }),

      validateTrack: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/tracks/${id}/validate`,
          method: "POST",
        }),
      }),

      validateRelease: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/releases/${id}/validate`,
          method: "POST",
        }),
      }),

      submitRelease: builder.mutation({
        query: ({ id, rightsConfirmed }: { id: string; rightsConfirmed?: boolean }) => ({
          url: `/releases/${id}/submit`,
          method: "POST",
          body: { rightsConfirmed },
        }),
      }),

      approveRelease: builder.mutation({
        query: ({ id, checklist }: { id: string; checklist: string[] }) => ({
          url: `/releases/${id}/approve`,
          method: "POST",
          body: { checklist },
        }),
      }),

      claimReleaseReview: builder.mutation({
        query: (id: string) => ({ url: `/releases/${id}/review/claim`, method: "POST" }),
      }),

      releaseReleaseReview: builder.mutation({
        query: (id: string) => ({ url: `/releases/${id}/review/release`, method: "POST" }),
      }),

      rejectRelease: builder.mutation({
        query: ({ id, ...body }: { id: string; reasonCode: string; reviewNotes: string }) => ({
          url: `/releases/${id}/reject`,
          method: "POST",
          body,
        }),
      }),

      createTrackContributor: builder.mutation({
        query: (body: {
          trackId: string;
          contributorId: string;
          role: string;
          sequenceNumber?: number;
        }) => ({
          url: "/track-contributors",
          method: "POST",
          body,
        }),
      }),

      createBulkTrackContributors: builder.mutation({
        query: (body: {
          trackId: string;
          contributorId: string;
          roles: string[];
        }) => ({
          url: "/track-contributors/bulk",
          method: "POST",
          body,
        }),
      }),

      updateTrackContributor: builder.mutation({
        query: ({
          id,
          body,
        }: {
          id: string;
          body: { sequenceNumber?: number };
        }) => ({
          url: `/track-contributors/${id}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteTrackContributor: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/track-contributors/${id}`,
          method: "DELETE",
        }),
      }),

      createReleaseContributor: builder.mutation({
        query: (body: {
          releaseId: string;
          contributorId: string;
          role: string;
          sequenceNumber?: number;
        }) => ({
          url: "/release-contributors",
          method: "POST",
          body,
        }),
      }),

      createBulkReleaseContributors: builder.mutation({
        query: (body: {
          releaseId: string;
          contributorId: string;
          roles: string[];
        }) => ({
          url: "/release-contributors/bulk",
          method: "POST",
          body,
        }),
      }),

      updateReleaseContributor: builder.mutation({
        query: ({
          id,
          body,
        }: {
          id: string;
          body: { sequenceNumber?: number };
        }) => ({
          url: `/release-contributors/${id}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteReleaseContributor: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/release-contributors/${id}`,
          method: "DELETE",
        }),
      }),

      createReleaseDeal: builder.mutation({
        query: ({
          releaseId,
          body,
        }: {
          releaseId: string;
          body: CreateDealPayload;
        }) => ({
          url: `/releases/${releaseId}/deals`,
          method: "POST",
          body,
        }),
      }),

      updateReleaseDeal: builder.mutation({
        query: ({
          releaseId,
          dealId,
          body,
        }: {
          releaseId: string;
          dealId: string;
          body: UpdateDealPayload;
        }) => ({
          url: `/releases/${releaseId}/deals/${dealId}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteReleaseDeal: builder.mutation({
        query: ({
          releaseId,
          dealId,
        }: {
          releaseId: string;
          dealId: string;
        }) => ({
          url: `/releases/${releaseId}/deals/${dealId}`,
          method: "DELETE",
        }),
      }),

      createReleaseLabel: builder.mutation({
        query: ({
          releaseId,
          body,
        }: {
          releaseId: string;
          body: CreateReleaseLabelPayload;
        }) => ({
          url: `/releases/${releaseId}/labels`,
          method: "POST",
          body,
        }),
      }),

      updateReleaseLabel: builder.mutation({
        query: ({
          releaseId,
          releaseLabelId,
          body,
        }: {
          releaseId: string;
          releaseLabelId: string;
          body: UpdateReleaseLabelPayload;
        }) => ({
          url: `/releases/${releaseId}/labels/${releaseLabelId}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteReleaseLabel: builder.mutation({
        query: ({
          releaseId,
          releaseLabelId,
        }: {
          releaseId: string;
          releaseLabelId: string;
        }) => ({
          url: `/releases/${releaseId}/labels/${releaseLabelId}`,
          method: "DELETE",
        }),
      }),

      createRelatedRelease: builder.mutation({
        query: ({
          releaseId,
          body,
        }: {
          releaseId: string;
          body: RelatedReleasePayload;
        }) => ({
          url: `/releases/${releaseId}/related-releases`,
          method: "POST",
          body,
        }),
      }),

      updateRelatedRelease: builder.mutation({
        query: ({
          releaseId,
          relatedReleaseId,
          body,
        }: {
          releaseId: string;
          relatedReleaseId: string;
          body: RelatedReleasePayload;
        }) => ({
          url: `/releases/${releaseId}/related-releases/${relatedReleaseId}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteRelatedRelease: builder.mutation({
        query: ({
          releaseId,
          relatedReleaseId,
        }: {
          releaseId: string;
          relatedReleaseId: string;
        }) => ({
          url: `/releases/${releaseId}/related-releases/${relatedReleaseId}`,
          method: "DELETE",
        }),
      }),

      createReleaseTerritoryDetail: builder.mutation({
        query: ({
          releaseId,
          body,
        }: {
          releaseId: string;
          body: ReleaseTerritoryDetailPayload;
        }) => ({
          url: `/releases/${releaseId}/territory-details`,
          method: "POST",
          body,
        }),
      }),

      updateReleaseTerritoryDetail: builder.mutation({
        query: ({
          releaseId,
          detailId,
          body,
        }: {
          releaseId: string;
          detailId: string;
          body: ReleaseTerritoryDetailPayload;
        }) => ({
          url: `/releases/${releaseId}/territory-details/${detailId}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteReleaseTerritoryDetail: builder.mutation({
        query: ({
          releaseId,
          detailId,
        }: {
          releaseId: string;
          detailId: string;
        }) => ({
          url: `/releases/${releaseId}/territory-details/${detailId}`,
          method: "DELETE",
        }),
      }),

      createTrackRightsController: builder.mutation({
        query: ({
          trackId,
          body,
        }: {
          trackId: string;
          body: CreateTrackRightsControllerPayload;
        }) => ({
          url: `/tracks/${trackId}/rights-controllers`,
          method: "POST",
          body,
        }),
      }),

      updateTrackRightsController: builder.mutation({
        query: ({
          trackId,
          trcId,
          body,
        }: {
          trackId: string;
          trcId: string;
          body: UpdateTrackRightsControllerPayload;
        }) => ({
          url: `/tracks/${trackId}/rights-controllers/${trcId}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteTrackRightsController: builder.mutation({
        query: ({
          trackId,
          trcId,
        }: {
          trackId: string;
          trcId: string;
        }) => ({
          url: `/tracks/${trackId}/rights-controllers/${trcId}`,
          method: "DELETE",
        }),
      }),


      assignReleaseStores: builder.mutation({
        query: ({ id, storeIds }: { id: string; storeIds: string[] }) => ({
          url: `/releases/${id}/stores`,
          method: 'POST',
          body: { storeIds },
        }),
      }),

      // DELIVERY
      retryDelivery: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/deliveries/${id}/retry`,
          method: 'POST',
        }),
      }),

      cancelDelivery: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/deliveries/${id}/cancel`,
          method: 'POST',
        }),
      }),

      markDeliverySent: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/deliveries/${id}/mark-sent`,
          method: 'POST',
        }),
      }),

      recordDeliveryStatus: builder.mutation({
        query: ({ id, body }: { id: string; body: RecordDeliveryStatusPayload }) => ({
          url: `/deliveries/${id}/status`,
          method: 'POST',
          body,
        }),
      }),

      deliverRelease: builder.mutation({
        query: ({ releaseId }: { releaseId: string }) => ({
          url: `/releases/${releaseId}/deliver`,
          method: 'POST',
        }),
      }),

      startReleaseChange: builder.mutation<{ data: { id: string } }, string>({
        query: (releaseId) => ({ url: `/releases/${releaseId}/revision`, method: 'POST' }),
      }),

      requestTakedown: builder.mutation({
        query: ({ releaseId, reason }: { releaseId: string; reason: string }) => ({
          url: `/releases/${releaseId}/takedown-request`,
          method: 'POST',
          body: { reason },
        }),
      }),

      approveTakedown: builder.mutation({
        query: ({ releaseId }: { releaseId: string }) => ({
          url: `/releases/${releaseId}/takedown-request/approve`,
          method: 'POST',
        }),
      }),

      declineTakedown: builder.mutation({
        query: ({ releaseId }: { releaseId: string }) => ({
          url: `/releases/${releaseId}/takedown-request/decline`,
          method: 'POST',
        }),
      }),

      createDeliveryPartner: builder.mutation({
        query: (body: CreatePartnerPayload) => ({ url: '/delivery-partners', method: 'POST', body }),
      }),

      updateDeliveryPartner: builder.mutation({
        query: ({ id, body }: { id: string; body: UpdatePartnerPayload }) => ({
          url: `/delivery-partners/${id}`,
          method: 'PATCH',
          body,
        }),
      }),

      uploadReport: builder.mutation<ReportResponse, { file: File; partnerId: string }>({
        query: ({ file, partnerId }) => {
          const body = new FormData();
          body.append('partnerId', partnerId);
          body.append('file', file);
          return { url: '/reports', method: 'POST', body };
        },
      }),

      runReport: builder.mutation<ReportResponse, string>({
        query: (id) => ({ url: `/reports/${id}/run`, method: 'POST' }),
      }),

      requestPayout: builder.mutation<
        unknown,
        { workspaceId: string; body: { currency: string; amountMinor: string; code: string } }
      >({
        query: ({ workspaceId, body }) => ({ url: `/workspaces/${workspaceId}/payouts`, method: 'POST', body }),
      }),

      cancelPayout: builder.mutation<unknown, { workspaceId: string; payoutId: string }>({
        query: ({ workspaceId, payoutId }) => ({
          url: `/workspaces/${workspaceId}/payouts/${payoutId}/cancel`,
          method: 'POST',
        }),
      }),

      decidePayout: builder.mutation<unknown, { id: string } & PayoutDecision>({
        query: ({ id, action, body }) => ({ url: `/payouts/${id}/${action}`, method: 'POST', body }),
      }),

      proposeSplit: builder.mutation<{ data: SplitSheet[] }, { trackId: string; body: SplitProposal }>({
        query: ({ trackId, body }) => ({ url: `/tracks/${trackId}/splits`, method: 'POST', body }),
      }),

      withdrawSplit: builder.mutation<{ data: SplitSheet[] }, string>({
        query: (trackId) => ({ url: `/tracks/${trackId}/splits/waiting`, method: 'DELETE' }),
      }),

      answerSplit: builder.mutation<{ data: MySplit[] }, { id: string; accept: boolean }>({
        query: ({ id, accept }) => ({ url: `/splits/${id}/answer`, method: 'POST', body: { accept } }),
      }),

      postReport: builder.mutation<ReportResponse, string>({
        query: (id) => ({ url: `/reports/${id}/post`, method: 'POST' }),
      }),

      undoReportPosting: builder.mutation<ReportResponse, { id: string; postingId: string }>({
        query: ({ id, postingId }) => ({
          url: `/reports/${id}/postings/${postingId}/undo`,
          method: 'POST',
        }),
      }),

      setStoreRoute: builder.mutation({
        query: ({ storeId, partnerId }: { storeId: string; partnerId: string }) => ({
          url: `/stores/${storeId}/route`,
          method: 'PUT',
          body: { partnerId },
        }),
      }),

      updateStore: builder.mutation({
        query: ({
          id,
          body,
        }: {
          id: string;
          body: UpdateStorePayload;
        }) => ({
          url: `/stores/${id}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteReleaseStore: builder.mutation({
        query: ({ id, releaseStoreId }: { id: string; releaseStoreId: string }) => ({
          url: `/releases/${id}/stores/${releaseStoreId}`,
          method: 'DELETE',
        }),
      }),
      createLyrics: builder.mutation({
        query: (body: Record<string, unknown>) => ({
          url: "/lyrics",
          method: "POST",
          body,
        }),
      }),

      updateLyrics: builder.mutation({
        query: ({ id, body }: { id: string; body: Record<string, unknown> }) => ({
          url: `/lyrics/${id}`,
          method: "PATCH",
          body,
        }),
      }),

      deleteLyrics: builder.mutation({
        query: ({ id }: { id: string }) => ({
          url: `/lyrics/${id}`,
          method: "DELETE",
        }),
      }),
    };
  },
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useCreateInvitationMutation,
  useRequestInvitationMutation,
  useCreateBulkInvitationsMutation,
  useApproveInvitationMutation,
  useRevokeInvitationMutation,
  useValidateInvitationTokenQuery,
  useCompleteInvitationMutation,
  useMarkNotificationsReadMutation,
  useSetNotificationMutation,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useEndSessionMutation,
  useEndOtherSessionsMutation,
  useRequestContributorVerificationMutation,
  useClaimVerificationRequestMutation,
  useReleaseVerificationRequestMutation,
  useDecideVerificationRequestMutation,
  useRequestPasswordResetMutation,
  useValidatePasswordResetTokenMutation,
  useConfirmPasswordResetMutation,
  useVerifyEmailMutation,
  useResendEmailVerificationMutation,
  useLazyListLabelsQuery,
  useCreateLabelMutation,
  useUpdateLabelMutation,
  useCreateGenreMutation,
  useCreateReleaseMutation,
  useCreateWorkspaceMutation,
  useUpdateWorkspaceMutation,
  useAddWorkspaceMemberMutation,
  useUpdateWorkspaceMemberMutation,
  useRemoveWorkspaceMemberMutation,
  useCancelWorkspaceInvitationMutation,
  useSaveReleaseMutation,
  useCreateTracksBulkMutation,
  useDeleteReleaseMutation,
  useUploadReleaseCoverArtMutation,
  useUpdateReleaseOverviewMutation,
  useUpdateReleaseTerritoriesMutation,
  useUpsertReleaseGenreMutation,
  useDeleteReleaseGenreMutation,
  useCreateContributorMutation,
  useUpdateContributorMutation,
  useDeleteContributorMutation,
  useAssignContributorManagerMutation,
  useUnassignContributorManagerMutation,
  useCreateContributorMembershipMutation,
  useDeleteContributorMembershipMutation,
  useCreateTrackMutation,
  useUpdateTrackMutation,
  useReorderTracksMutation,
  useDeleteTrackAudioMutation,
  useDeleteTrackMutation,
  useValidateTrackMutation,
  useValidateReleaseMutation,
  useSubmitReleaseMutation,
  useApproveReleaseMutation,
  useClaimReleaseReviewMutation,
  useReleaseReleaseReviewMutation,
  useRejectReleaseMutation,
  useCreateTrackContributorMutation,
  useCreateBulkTrackContributorsMutation,
  useUpdateTrackContributorMutation,
  useDeleteTrackContributorMutation,
  useCreateReleaseContributorMutation,
  useCreateBulkReleaseContributorsMutation,
  useUpdateReleaseContributorMutation,
  useDeleteReleaseContributorMutation,
  useCreateReleaseDealMutation,
  useUpdateReleaseDealMutation,
  useDeleteReleaseDealMutation,
  useCreateReleaseLabelMutation,
  useUpdateReleaseLabelMutation,
  useDeleteReleaseLabelMutation,
  useCreateRelatedReleaseMutation,
  useUpdateRelatedReleaseMutation,
  useDeleteRelatedReleaseMutation,
  useCreateReleaseTerritoryDetailMutation,
  useUpdateReleaseTerritoryDetailMutation,
  useDeleteReleaseTerritoryDetailMutation,
  useCreateTrackRightsControllerMutation,
  useUpdateTrackRightsControllerMutation,
  useDeleteTrackRightsControllerMutation,
  useAssignReleaseStoresMutation,
  useUpdateStoreMutation,
  useRetryDeliveryMutation,
  useCancelDeliveryMutation,
  useMarkDeliverySentMutation,
  useRecordDeliveryStatusMutation,
  useDeliverReleaseMutation,
  useStartReleaseChangeMutation,
  useRequestTakedownMutation,
  useApproveTakedownMutation,
  useDeclineTakedownMutation,
  useCreateDeliveryPartnerMutation,
  useUpdateDeliveryPartnerMutation,
  useUploadReportMutation,
  useRunReportMutation,
  useRequestPayoutMutation,
  useCancelPayoutMutation,
  useDecidePayoutMutation,
  useProposeSplitMutation,
  useWithdrawSplitMutation,
  useAnswerSplitMutation,
  usePostReportMutation,
  useUndoReportPostingMutation,
  useSetStoreRouteMutation,
  useDeleteReleaseStoreMutation,
  useCreateLyricsMutation,
  useUpdateLyricsMutation,
  useDeleteLyricsMutation,
  useCreateRoleMutation,
  useUpdateRoleMutation,
  useDeleteRoleMutation,
  useSetRolePermissionsMutation,
  useSetUserRolesMutation,
  useSetUserStatusMutation,
  useLoginWithCodeMutation,
  useStartMfaMutation,
  useConfirmMfaMutation,
  useStopMfaMutation,
  useExportAccountMutation,
  useRequestAccountDeletionMutation,
  useCancelAccountDeletionMutation,
  useRenewRecoveryCodesMutation,
  useResetUserMfaMutation,
} = apiMutationSlice;
export default apiMutationSlice;
