import { SetMetadata } from '@nestjs/common';
import { PERMISSIONS } from '../../constants/permission.constants';

export const PERMISSIONS_KEY = 'permissions';
export const ANY_PERMISSION_KEY = 'anyPermission';
export const PUBLIC_KEY = 'publicEndpoint';
export const BEFORE_PASSWORD_CHANGE_KEY = 'beforePasswordChange';
export const BEFORE_MFA_SETUP_KEY = 'beforeMfaSetup';

/** The user must hold every one of these. */
export const Permissions = (...permissions: PERMISSIONS[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/** The user must hold at least one of these. */
export const AnyPermission = (...permissions: PERMISSIONS[]) =>
  SetMetadata(ANY_PERMISSION_KEY, permissions);

/**
 * Marks an endpoint that is meant to have no permission: open to anyone, or
 * to any signed-in user. Every endpoint carries this or a permission; a test
 * walks the route table and fails on one that carries neither.
 */
export const Public = (reason: string) => SetMetadata(PUBLIC_KEY, reason);

/** Open to a user who still has to replace the password they were given. */
export const BeforePasswordChange = () => SetMetadata(BEFORE_PASSWORD_CHANGE_KEY, true);

/** Open to a user who has to set up two-step sign-in before anything else. */
export const BeforeMfaSetup = () => SetMetadata(BEFORE_MFA_SETUP_KEY, true);
