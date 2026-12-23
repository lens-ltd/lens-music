import RosterPage from "./pages/workspaces/RosterPage";
import WorkspacePage from "./pages/workspaces/WorkspacePage";
import { Navigate, Route, Routes } from "react-router-dom";
import { ReactElement, Suspense, lazy } from "react";
import { RouteErrorBoundary } from "./components/feedbacks/ErrorBoundary";
import Login from "./pages/authentication/Login";
import SignUp from "./pages/authentication/SignUp";
import RequestInvitation from "./pages/authentication/RequestInvitation";
import CompleteInvitation from "./pages/authentication/CompleteInvitation";
import ForgotPassword from "./pages/authentication/ForgotPassword";
import ResetPassword from "./pages/authentication/ResetPassword";
import VerifyEmailPage from "./pages/authentication/VerifyEmailPage";
import UserDashboard from "./pages/dashboard/UserDashboard";
import AuthenticatedRoutes from "./outlets/AuthenticatedRoutes";
import ListLabels from "./pages/labels/ListLabels";
import TracksPage from "./pages/tracks/TracksPage";
import ReleasesPage from "./pages/releases/ReleasesPage";
import LandingPage from "./pages/landing/LandingPage";
import ListLyrics from "./pages/lyrics/ListLyrics";
import CreateLyrics from "./pages/lyrics/CreateLyrics";
import SyncLyrics from "./pages/lyrics/SyncLyrics";
import NotFoundPage from "./pages/common/NotFoundPage";

// Left out of production bundles: the import only exists in development.
const ComponentsDemo = import.meta.env.DEV
  ? lazy(() => import("./pages/dev/ComponentsDemo"))
  : null;
import PrivacyPolicy from "./pages/legal/PrivacyPolicy";
import TermsOfService from "./pages/legal/TermsOfService";
import ArtistAgreement from "./pages/legal/ArtistAgreement";
import RolesPage from "./pages/roles/RolesPage";
import CreateRolePage from "./pages/roles/CreateRolePage";
import RoleDetailsPage from "./pages/roles/RoleDetailsPage";
import EditRolePage from "./pages/roles/EditRolePage";
import AuditLogPage from "./pages/audit/AuditLogPage";
import ReleaseWizardPage from "./pages/releases/ReleaseWizardPage";
import ReleaseDetailsPage from "./pages/releases/ReleaseDetailsPage";
import ReleaseSubmittedPage from "./pages/releases/ReleaseSubmittedPage";
import ContributorsPage from "./pages/contributors/ContributorsPage";
import CreateContributorPage from "./pages/contributors/CreateContributorPage";
import UpdateContributorPage from "./pages/contributors/UpdateContributorPage";
import ContributorDetailsPage from "./pages/contributors/ContributorDetailsPage";
import ContributorMembershipsPage from "./pages/contributors/ContributorMembershipsPage";
import ManageReleaseTrack from "./pages/tracks/ManageReleaseTrack";
import TrackDetailsPage from "./pages/tracks/TrackDetailsPage";
import Seo, { SeoProps } from "@/components/seo/Seo";
import UsersPage from "./pages/users/UsersPage";
import UserDetailsPage from "./pages/users/UserDetailsPage";
import UserInvitationsPage from "./pages/users/UserInvitationsPage";
import CreateUserInvitationPage from "./pages/users/CreateUserInvitationPage";
import StoresPage from "./pages/stores/StoresPage";
import StoreDetailsPage from "./pages/stores/StoreDetailsPage";
import DeliveriesPage from "./pages/delivery/DeliveriesPage";
import ReportsPage from "./pages/reports/ReportsPage";
import SplitsPage from "./pages/splits/SplitsPage";
import PayoutsPage from "./pages/payouts/PayoutsPage";
import EarningsPage from "./pages/earnings/EarningsPage";
import ReportDetailsPage from "./pages/reports/ReportDetailsPage";
import DeliveryDetailsPage from "./pages/delivery/DeliveryDetailsPage";
import ReleaseReviewPage from "./pages/releases/review/ReleaseReviewPage";
import ReleaseReviewDetailPage from "./pages/releases/review/ReleaseReviewDetailPage";
import ContributorVerificationQueuePage from "./pages/contributors/ContributorVerificationQueuePage";
import VerificationRequestPage from "./pages/contributors/VerificationRequestPage";
import NotificationsPage from "./pages/settings/NotificationsPage";
import SecurityPage from "./pages/settings/SecurityPage";
import UserProfilePage from "./pages/settings/UserProfilePage";
import RequirePermission from "./components/auth/RequirePermission";
import { PERMISSIONS } from "./constants/permission.constants";

type RouteSeoConfig = Omit<SeoProps, "children">;

const routeSeo = {
  landing: {
    title: "Music Distribution for Independent Artists",
    description:
      "Release your music on Spotify, Apple Music and 150+ stores for free. Lens keeps 15% of earnings, and only once your music earns.",
  },
  login: {
    title: "Sign In",
    description:
      "Access your Lens Music dashboard to manage releases, contributors, lyrics, and catalog performance.",
  },
  signup: {
    title: "Create Account",
    description:
      "Create your Lens Music account and start distributing music, organizing contributors, and managing releases.",
  },
  verifyEmail: {
    title: "Confirm Your Email",
    description:
      "Confirm the email address on your Lens Music account so you can submit releases for review.",
  },
  requestInvitation: {
    title: "Request Invitation",
    description:
      "Request access to Lens Music so an admin can review and send you an invitation.",
  },
  dashboard: {
    title: "Dashboard Overview",
    description:
      "Track catalog health, release workflow progress, and store delivery status from your Lens Music dashboard.",
  },
  workspace: {
    title: "Workspace",
    description: "Settings of your Lens Music workspace and the people who work in it.",
  },
  roster: {
    title: "Artists",
    description: "The artists of your label, their verification and their releases.",
  },
  labels: {
    title: "Labels",
    description:
      "View and manage record label details connected to your Lens Music distribution workflow.",
  },
  stores: {
    title: "Stores and partners",
    description:
      "The stores Lens Music delivers to and the partners that carry releases to them.",
  },
  storeDetails: {
    title: "Store Details",
    description:
      "A store and the partner that carries releases to it.",
  },
  delivery: {
    title: "Delivery",
    description:
      "Every delivery to a partner, its status and what waits for a person.",
  },
  deliveryDetails: {
    title: "Delivery Details",
    description:
      "One delivery: what was sent, to whom, and what came back.",
  },
  splits: {
    title: "Splits",
    description: "Shares of tracks that others offered you.",
  },

  payouts: {
    title: "Payouts",
    description: "Requests from owners to be paid.",
  },

  earnings: {
    title: "Earnings",
    description: "What your releases have earned.",
  },
  reports: {
    title: "Sales reports",
    description: "Sales reports from partners, what they add up to and what has no release.",
  },
  releases: {
    title: "Releases",
    description:
      "Track release status, organize catalog delivery, and manage publishing workflows inside Lens Music.",
  },
  releaseDetails: {
    title: "Release",
    description:
      "See a release, its tracks and credits, and where it stands at each store.",
  },
  releaseReview: {
    title: "Release Review",
    description:
      "Review releases submitted for approval, approve them for delivery, or request changes with feedback.",
  },
  releaseReviewDetail: {
    title: "Release Review Detail",
    description:
      "View everything submitted for a release, prior feedback, and approve or request changes.",
  },
  releaseWizard: {
    title: "Release Wizard",
    description:
      "Complete release setup, upload assets, and finalize distribution details for your next Lens Music release.",
  },
  manageTrack: {
    title: "Manage Release Track",
    description:
      "Edit track details, contributors, rights, and metadata for a release track in Lens Music.",
  },
  trackDetails: {
    title: "Track Details",
    description:
      "View track metadata, audio files, contributors, and lyrics for a release track in Lens Music.",
  },
  contributors: {
    title: "Contributors",
    description:
      "Manage contributor records, roles, profile links, and membership relationships across your catalog.",
  },
  contributorVerification: {
    title: "Contributor Verification",
    description:
      "Review contributors awaiting verification and approve or reject their verified status.",
  },
  createContributor: {
    title: "Create Contributor",
    description:
      "Add a new contributor profile with identity, role, and store metadata in Lens Music.",
  },
  updateContributor: {
    title: "Update Contributor",
    description:
      "Edit contributor details, status, and profile information in your Lens Music workspace.",
  },
  contributorMemberships: {
    title: "Contributor Memberships",
    description:
      "Review and manage membership relationships attached to a contributor in Lens Music.",
  },
  contributorDetails: {
    title: "Contributor Details",
    description:
      "View contributor identity, profile links, verification status, and related memberships in Lens Music.",
  },
  tracks: {
    title: "Tracks",
    description: "Every track of your releases, by title, release or ISRC.",
  },
  lyrics: {
    title: "Lyrics",
    description:
      "Manage lyric records, synchronization workflows, and catalog text assets in Lens Music.",
  },
  createLyrics: {
    title: "Create Lyrics",
    description:
      "Add new lyric content and prepare it for your Lens Music release workflow.",
  },
  syncLyrics: {
    title: "Sync Lyrics",
    description:
      "Synchronize timed lyrics for tracks and keep listening experiences aligned across platforms.",
  },
  roles: {
    title: "Roles",
    description:
      "Review role definitions and access-related configuration inside the Lens Music client.",
  },
  auditLog: {
    title: "Audit Log",
    description:
      "Review every change made in the Lens Music client, with who made it and when.",
  },
  users: {
    title: "Users",
    description:
      "Review user records and access-related configuration inside the Lens Music client.",
  },
  userDetails: {
    title: "User Details",
    description:
      "Review a Lens Music user's identity, account status, and access context.",
  },
  userInvitations: {
    title: "User Invitations",
    description:
      "Review invitation status, resend failed invitations, and revoke pending access requests.",
  },
  createUserInvitation: {
    title: "Create User Invitation",
    description:
      "Send single or bulk invitations to teammates who need access to the Lens Music dashboard.",
  },
  profile: {
    title: "User Profile",
    description:
      "View and manage your personal profile information, account details, and permissions in Lens Music.",
  },
  security: {
    title: "Sign-in and Security",
    description:
      "Change your password and see where your Lens Music account is signed in.",
  },
  notifications: {
    title: "Notifications",
    description: "Choose which emails Lens Music sends you.",
  },
  notFound: {
    title: "Page Not Found",
    description:
      "The page you requested could not be found. Return to Lens Music to continue browsing or managing your catalog.",
  },
  privacyPolicy: {
    title: "Privacy Policy",
    description:
      "Learn how Lens Music collects, uses, and protects your personal information and data privacy rights.",
  },
  termsOfService: {
    title: "Terms of Service",
    description:
      "Review the terms and conditions governing your use of the Lens Music platform and distribution services.",
  },
  artistAgreement: {
    title: "Artist Agreement",
    description:
      "Understand the distribution rights, revenue share model, and obligations for artists using Lens Music.",
  },
} satisfies Record<string, RouteSeoConfig>;

// Every routed page gets its own error boundary, so a crash in one page
// leaves the app shell and other routes working.
/** A page that opens only for someone holding one of these permissions. */
const gated = (element: ReactElement, seo: RouteSeoConfig, ...any: PERMISSIONS[]) =>
  withSeo(<RequirePermission any={any}>{element}</RequirePermission>, seo);

const withSeo = (element: ReactElement, seo: RouteSeoConfig) => (
  <RouteErrorBoundary>
    <Seo {...seo}>{element}</Seo>
  </RouteErrorBoundary>
);

const Router = () => {
  return (
    <>
      <Routes>
        {/* REDIRECT */}
        {/* COMPONENT DEMO (development builds only) */}
        {ComponentsDemo && (
          <Route
            path="/dev/components"
            element={
              <Suspense fallback={null}>
                <ComponentsDemo />
              </Suspense>
            }
          />
        )}

        {/* LANDING PAGE */}
        <Route path="/" element={withSeo(<LandingPage />, routeSeo.landing)} />

        {/* LEGAL PAGES */}
        <Route
          path="/privacy-policy"
          element={withSeo(<PrivacyPolicy />, routeSeo.privacyPolicy)}
        />
        <Route
          path="/terms-of-service"
          element={withSeo(<TermsOfService />, routeSeo.termsOfService)}
        />
        <Route
          path="/artist-agreement"
          element={withSeo(<ArtistAgreement />, routeSeo.artistAgreement)}
        />

        {/* AUTHENTICATION */}
        <Route path="/auth/login" element={<Login />} />
        <Route
          path="/auth/signup"
          element={withSeo(<SignUp />, routeSeo.signup)}
        />
        <Route
          path="/auth/request-invitation"
          element={withSeo(<RequestInvitation />, routeSeo.requestInvitation)}
        />
        <Route
          path="/auth/invitation/:token?"
          element={<CompleteInvitation />}
        />
        <Route path="/auth/forgot-password" element={<ForgotPassword />} />
        <Route path="/auth/reset-password/:token?" element={<ResetPassword />} />
        <Route
          path="/auth/verify-email/:token?"
          element={withSeo(<VerifyEmailPage />, routeSeo.verifyEmail)}
        />

        {/* AUTHENTICATED ROUTES */}
        <Route element={<AuthenticatedRoutes />}>
          {/* DASHBOARD */}
          <Route
            path="/dashboard"
            element={withSeo(<UserDashboard />, routeSeo.dashboard)}
          />

          {/* LABEL ROUTES */}
          <Route path="/workspace">
            <Route path="" element={withSeo(<WorkspacePage />, routeSeo.workspace)} />
            <Route
              path="artists"
              element={gated(<RosterPage />, routeSeo.roster, PERMISSIONS.READ_CONTRIBUTOR)}
            />
          </Route>
          <Route path="/labels">
            <Route path="" element={gated(<ListLabels />, routeSeo.labels, PERMISSIONS.READ_LABEL)} />
          </Route>

          <Route path="/stores">
            <Route
              path=""
              element={gated(<StoresPage />, routeSeo.stores, PERMISSIONS.READ_DELIVERY)}
            />
            <Route
              path=":id"
              element={gated(<StoreDetailsPage />, routeSeo.storeDetails, PERMISSIONS.READ_DELIVERY)}
            />
          </Route>

          <Route path="/delivery">
            <Route
              path=""
              element={gated(<DeliveriesPage />, routeSeo.delivery, PERMISSIONS.READ_DELIVERY)}
            />
            <Route
              path=":id"
              element={gated(<DeliveryDetailsPage />, routeSeo.deliveryDetails, PERMISSIONS.READ_DELIVERY)}
            />
          </Route>

          <Route path="/payouts" element={gated(<PayoutsPage />, routeSeo.payouts, PERMISSIONS.MANAGE_PAYOUTS)} />
          <Route path="/splits" element={withSeo(<SplitsPage />, routeSeo.splits)} />
          <Route
            path="/earnings"
            element={gated(<EarningsPage />, routeSeo.earnings, PERMISSIONS.READ_EARNINGS)}
          />

          <Route path="/reports">
            <Route
              path=""
              element={gated(<ReportsPage />, routeSeo.reports, PERMISSIONS.READ_REPORTS)}
            />
            <Route
              path=":id"
              element={gated(<ReportDetailsPage />, routeSeo.reports, PERMISSIONS.READ_REPORTS)}
            />
          </Route>

          {/* RELEASE ROUTES */}
          <Route path="/releases">
            <Route
              path=""
              element={gated(<ReleasesPage />, routeSeo.releases, PERMISSIONS.READ_RELEASE)}
            />
            <Route
              path="review"
              element={gated(<ReleaseReviewPage />, routeSeo.releaseReview, PERMISSIONS.REVIEW_RELEASE)}
            />
            <Route
              path=":id/review"
              element={gated(<ReleaseReviewDetailPage />, routeSeo.releaseReviewDetail, PERMISSIONS.REVIEW_RELEASE)}
            />
            <Route
              path=":id"
              element={gated(<ReleaseDetailsPage />, routeSeo.releaseDetails, PERMISSIONS.READ_RELEASE)}
            />
            <Route
              path=":id/wizard"
              element={gated(<ReleaseWizardPage />, routeSeo.releaseWizard, PERMISSIONS.UPDATE_RELEASE)}
            />
            <Route
              path=":id/submitted"
              element={gated(<ReleaseSubmittedPage />, routeSeo.releaseDetails, PERMISSIONS.READ_RELEASE)}
            />
            <Route
              path=":id/manage-tracks/:trackId"
              element={gated(<ManageReleaseTrack />, routeSeo.manageTrack, PERMISSIONS.UPDATE_TRACK)}
            />
            <Route
              path=":id/tracks/:trackId"
              element={gated(<TrackDetailsPage />, routeSeo.trackDetails, PERMISSIONS.READ_TRACK)}
            />
          </Route>

          {/* CONTRIBUTORS ROUTES */}
          <Route path="/contributors">
            <Route
              path=""
              element={gated(<ContributorsPage />, routeSeo.contributors, PERMISSIONS.READ_CONTRIBUTOR)}
            />
            <Route
              path="verification"
              element={gated(<ContributorVerificationQueuePage />, routeSeo.contributorVerification, PERMISSIONS.VERIFY_CONTRIBUTOR)}
            />
            <Route
              path="verification/:id"
              element={gated(<VerificationRequestPage />, routeSeo.contributorVerification, PERMISSIONS.VERIFY_CONTRIBUTOR)}
            />
            <Route
              path="create"
              element={gated(<CreateContributorPage />, routeSeo.createContributor, PERMISSIONS.CREATE_CONTRIBUTOR)}
            />
            <Route
              path=":id/update"
              element={gated(<UpdateContributorPage />, routeSeo.updateContributor, PERMISSIONS.UPDATE_CONTRIBUTOR)}
            />
            <Route
              path=":id/memberships"
              element={gated(<ContributorMembershipsPage />, routeSeo.contributorMemberships, PERMISSIONS.READ_CONTRIBUTOR)}
            />
            <Route
              path=":id"
              element={gated(<ContributorDetailsPage />, routeSeo.contributorDetails, PERMISSIONS.READ_CONTRIBUTOR)}
            />
          </Route>

          <Route path="/tracks" element={gated(<TracksPage />, routeSeo.tracks, PERMISSIONS.READ_TRACK)} />

          {/* LYRICS ROUTES */}
          <Route path="/lyrics">
            <Route path="" element={gated(<ListLyrics />, routeSeo.lyrics, PERMISSIONS.READ_LYRICS)} />
            <Route
              path="create"
              element={gated(<CreateLyrics />, routeSeo.createLyrics, PERMISSIONS.CREATE_LYRICS)}
            />
            <Route
              path="sync"
              element={gated(<SyncLyrics />, routeSeo.syncLyrics, PERMISSIONS.SYNC_LYRICS)}
            />
          </Route>

          {/* USERS ROUTES */}
          <Route path="/users">
            <Route path="" element={gated(<UsersPage />, routeSeo.users, PERMISSIONS.READ_USER)} />
            <Route
              path="invitations"
              element={gated(<UserInvitationsPage />, routeSeo.userInvitations, PERMISSIONS.READ_INVITATION, PERMISSIONS.CREATE_INVITATION)}
            />
            <Route
              path="invitations/create"
              element={gated(<CreateUserInvitationPage />, routeSeo.createUserInvitation, PERMISSIONS.CREATE_INVITATION)}
            />
            <Route
              path=":id"
              element={gated(<UserDetailsPage />, routeSeo.userDetails, PERMISSIONS.READ_USER)}
            />
          </Route>

          {/* ROLES ROUTES */}
          <Route path="/roles">
            <Route path="" element={gated(<RolesPage />, routeSeo.roles, PERMISSIONS.READ_ROLE)} />
            <Route
              path="create"
              element={gated(<CreateRolePage />, routeSeo.roles, PERMISSIONS.MANAGE_ROLE)}
            />
            <Route
              path=":id"
              element={gated(<RoleDetailsPage />, routeSeo.roles, PERMISSIONS.READ_ROLE)}
            />
            <Route
              path=":id/edit"
              element={gated(<EditRolePage />, routeSeo.roles, PERMISSIONS.MANAGE_ROLE)}
            />
          </Route>

          {/* AUDIT LOG ROUTE */}
          <Route
            path="/audit-log"
            element={gated(<AuditLogPage />, routeSeo.auditLog, PERMISSIONS.READ_AUDIT_LOG)}
          />

          {/* SETTINGS ROUTES */}
          <Route
            path="/settings"
            element={withSeo(<UserProfilePage />, routeSeo.profile)}
          />
          <Route
            path="/settings/security"
            element={withSeo(<SecurityPage />, routeSeo.security)}
          />
          <Route
            path="/settings/notifications"
            element={withSeo(<NotificationsPage />, routeSeo.notifications)}
          />
          {/* The addresses before there was a Settings page. */}
          <Route path="/profile" element={<Navigate to="/settings" replace />} />
          <Route path="/profile/security" element={<Navigate to="/settings/security" replace />} />
        </Route>

        {/* NOT FOUND */}
        <Route
          path="*"
          element={withSeo(<NotFoundPage />, routeSeo.notFound)}
        />
      </Routes>
    </>
  );
};

export default Router;
