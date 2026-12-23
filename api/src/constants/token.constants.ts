/** Who makes access tokens and who they are for. Any other token is refused. */
export const TOKEN_ISSUER = 'lens-music-api';
export const TOKEN_AUDIENCE = 'lens-music';

/** What an access token says: who, and which of their sessions. Never what they may do (RBAC-2). */
export interface AccessTokenClaims {
  sub: string;
  sid: string;
}
