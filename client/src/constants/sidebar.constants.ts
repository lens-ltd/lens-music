import { PERMISSIONS } from './permission.constants';
import { hasAnyPermission } from '@/hooks/auth/useCan';

import {
  LuBanknote,
  LuBriefcase,
  LuBuilding2,
  LuChartPie,
  LuClipboardCheck,
  LuDisc3,
  LuHouse,
  LuMail,
  LuMicVocal,
  LuMusic,
  LuScrollText,
  LuSend,
  LuSettings,
  LuShieldCheck,
  LuFileSpreadsheet,
  LuStore,
  LuTextQuote,
  LuUser,
  LuUsers,
  LuWallet,
} from 'react-icons/lu';
import type { IconType } from 'react-icons';

export interface SidebarNavigation {
  /** Key in i18n messages. */
  labelKey: string;
  path: string;
  icon: IconType;
  /** User must have at least one of these permission names (API strings). */
  requiredAnyPermissions?: string[];
  /** Addresses outside `path` that also belong to this item. */
  alsoMatches?: RegExp;
  /** Shown in a label's workspace only. */
  labelOnly?: boolean;
  /** Shown to the owners of the workspace only. */
  ownerOnly?: boolean;
}

export interface SidebarGroup {
  /** Key in i18n messages; the first group has no label. */
  labelKey?: string;
  items: SidebarNavigation[];
}

const sidebarGroupsDefinition: SidebarGroup[] = [
  {
    items: [
      { labelKey: 'nav.homePage', path: '/dashboard', icon: LuHouse },
      {
        labelKey: 'nav.releases',
        path: '/releases',
        icon: LuDisc3,
        requiredAnyPermissions: [PERMISSIONS.READ_RELEASE],
      },
      {
        labelKey: 'nav.contributors',
        path: '/contributors',
        icon: LuUsers,
        requiredAnyPermissions: [PERMISSIONS.READ_CONTRIBUTOR],
      },
    ],
  },
  {
    labelKey: 'nav.group.catalogue',
    items: [
      {
        labelKey: 'nav.roster',
        path: '/workspace/artists',
        icon: LuMicVocal,
        requiredAnyPermissions: [PERMISSIONS.READ_CONTRIBUTOR],
        labelOnly: true,
      },
      {
        labelKey: 'nav.tracks',
        path: '/tracks',
        icon: LuMusic,
        requiredAnyPermissions: [PERMISSIONS.READ_TRACK],
      },
      {
        labelKey: 'nav.labels',
        path: '/labels',
        icon: LuBuilding2,
        requiredAnyPermissions: [PERMISSIONS.READ_LABEL],
      },
      {
        labelKey: 'nav.lyrics',
        path: '/lyrics',
        icon: LuTextQuote,
        requiredAnyPermissions: [PERMISSIONS.READ_LYRICS],
      },
      {
        labelKey: 'nav.earnings',
        path: '/earnings',
        icon: LuWallet,
        requiredAnyPermissions: [PERMISSIONS.READ_EARNINGS],
        ownerOnly: true,
      },
      { labelKey: 'nav.splits', path: '/splits', icon: LuChartPie },
      { labelKey: 'nav.workspace', path: '/workspace', icon: LuSettings },
    ],
  },
  {
    labelKey: 'nav.group.operations',
    items: [
      {
        labelKey: 'nav.review',
        path: '/releases/review',
        alsoMatches: /^\/releases\/[^/]+\/review$/,
        icon: LuClipboardCheck,
        requiredAnyPermissions: [PERMISSIONS.REVIEW_RELEASE],
      },
      {
        labelKey: 'nav.verification',
        path: '/contributors/verification',
        icon: LuShieldCheck,
        requiredAnyPermissions: [PERMISSIONS.VERIFY_CONTRIBUTOR],
      },
      {
        labelKey: 'nav.delivery',
        path: '/delivery',
        icon: LuSend,
        requiredAnyPermissions: [PERMISSIONS.READ_DELIVERY],
      },
      {
        labelKey: 'nav.stores',
        path: '/stores',
        icon: LuStore,
        requiredAnyPermissions: [PERMISSIONS.READ_DELIVERY],
      },
      {
        labelKey: 'nav.reports',
        path: '/reports',
        icon: LuFileSpreadsheet,
        requiredAnyPermissions: [PERMISSIONS.READ_REPORTS],
      },
      {
        labelKey: 'nav.payouts',
        path: '/payouts',
        icon: LuBanknote,
        requiredAnyPermissions: [PERMISSIONS.MANAGE_PAYOUTS],
      },
    ],
  },
  {
    labelKey: 'nav.group.admin',
    items: [
      {
        labelKey: 'nav.users',
        path: '/users',
        icon: LuUser,
        requiredAnyPermissions: [PERMISSIONS.READ_USER],
      },
      {
        labelKey: 'nav.invitations',
        path: '/users/invitations',
        icon: LuMail,
        requiredAnyPermissions: [
          PERMISSIONS.CREATE_INVITATION,
          PERMISSIONS.READ_INVITATION,
        ],
      },
      {
        labelKey: 'nav.roles',
        path: '/roles',
        icon: LuBriefcase,
        requiredAnyPermissions: [PERMISSIONS.READ_ROLE],
      },
      {
        labelKey: 'nav.auditLog',
        path: '/audit-log',
        icon: LuScrollText,
        requiredAnyPermissions: [PERMISSIONS.READ_AUDIT_LOG],
      },
    ],
  },
];

/** Groups and items the user may see; a group with nothing left is dropped. */
export function getSidebarGroupsForUser(
  permissions: string[] | undefined,
  { isLabel = false, isOwner = false }: { isLabel?: boolean; isOwner?: boolean } = {},
): SidebarGroup[] {
  return sidebarGroupsDefinition
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          (isLabel || !item.labelOnly) &&
          (isOwner || !item.ownerOnly) &&
          hasAnyPermission(permissions, item.requiredAnyPermissions),
      ),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * The one item that owns a path: the longest item path that the pathname sits
 * under, so /releases/review lights Review and not Releases.
 */
export function findActiveSidebarPath(
  groups: SidebarGroup[],
  pathname: string,
): string | undefined {
  const items = groups.flatMap((group) => group.items);
  const claimed = items.find((item) => item.alsoMatches?.test(pathname));
  if (claimed) return claimed.path;
  return items
    .filter(
      (item) => pathname === item.path || pathname.startsWith(`${item.path}/`),
    )
    .sort((left, right) => right.path.length - left.path.length)[0]?.path;
}

export interface QuickCreateEntry {
  labelKey: string;
  /** Either a route or the release modal. */
  to?: string;
  action?: 'create-release';
  icon: IconType;
  requiredAnyPermissions?: string[];
}

const quickCreateDefinition: QuickCreateEntry[] = [
  {
    labelKey: 'create.release',
    action: 'create-release',
    icon: LuDisc3,
    requiredAnyPermissions: [PERMISSIONS.CREATE_RELEASE],
  },
  {
    labelKey: 'create.contributor',
    to: '/contributors/create',
    icon: LuUsers,
    requiredAnyPermissions: [PERMISSIONS.CREATE_CONTRIBUTOR],
  },
  {
    labelKey: 'create.invitation',
    to: '/users/invitations/create',
    icon: LuMail,
    requiredAnyPermissions: [PERMISSIONS.CREATE_INVITATION],
  },
  {
    labelKey: 'create.role',
    to: '/roles/create',
    icon: LuBriefcase,
    requiredAnyPermissions: [PERMISSIONS.MANAGE_ROLE],
  },
];

export function getQuickCreateForUser(
  permissions: string[] | undefined,
): QuickCreateEntry[] {
  return quickCreateDefinition.filter((entry) =>
    hasAnyPermission(permissions, entry.requiredAnyPermissions),
  );
}
