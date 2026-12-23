import type { CookieOptions, Request, Response } from 'express';
import { isLocalSite } from '../../config/http.config';
import { SESSION_MS } from '../access/sessions.service';

const NAME = 'lens_refresh';

const options = (): CookieOptions => ({
  httpOnly: true,
  // Safari keeps no secure cookie from http://localhost.
  secure: !isLocalSite(),
  sameSite: 'strict',
  path: '/api/auth',
});

/** The refresh token the browser holds. Page scripts cannot read it. */
export const setRefreshCookie = (response: Response, token: string): void => {
  response.cookie(NAME, token, { ...options(), maxAge: SESSION_MS });
};

export const clearRefreshCookie = (response: Response): void => {
  response.clearCookie(NAME, options());
};

export const readRefreshCookie = (request: Request): string | undefined =>
  request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${NAME}=`))
    ?.slice(NAME.length + 1);
