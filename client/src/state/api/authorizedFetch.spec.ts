import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/types/models/user.types';
import { authorizedFetch, connectSession, endSession } from './authorizedFetch';

const user = { id: 'u1' } as unknown as User;
let session: { token?: string; user?: User; workspaceId?: string };
let calls: Request[];
let refreshStatus: number | 'offline';

const pathOf = (request: Request) => new URL(request.url).pathname.replace('/api', '');
const refreshes = () => calls.filter((call) => pathOf(call) === '/auth/refresh');

beforeEach(() => {
  session = { token: 'old', user, workspaceId: 'w1' };
  calls = [];
  refreshStatus = 200;
  connectSession({
    read: () => session,
    renewed: ({ accessToken }) => (session = { ...session, token: accessToken }),
    ended: () => (session = {}),
  });
  vi.stubGlobal('fetch', async (input: RequestInfo, init?: RequestInit) => {
    const request = new Request(input, init);
    calls.push(request);
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (pathOf(request) === '/auth/refresh') {
      if (refreshStatus === 'offline') throw new TypeError('Failed to fetch');
      return Response.json({ data: { accessToken: 'new', user } }, { status: refreshStatus });
    }
    const isGood = request.headers.get('authorization') === 'Bearer new';
    return Response.json({ got: await request.text() }, { status: isGood ? 200 : 401 });
  });
});

const ask = (path = '/releases', init?: RequestInit) => authorizedFetch(`http://localhost/api${path}`, init);

describe('authorizedFetch', () => {
  it('renews once for requests that run out together, and sends each again whole', async () => {
    const answers = await Promise.all([ask('/a', { method: 'POST', body: 'one' }), ask('/b', { method: 'POST', body: 'two' }), ask('/c')]);
    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200]);
    expect(await answers[0].json()).toEqual({ got: 'one' });
    expect(refreshes()).toHaveLength(1);
    expect(calls.at(-1)!.headers.get('x-workspace-id')).toBe('w1');
  });

  it('ends the session when it cannot be renewed', async () => {
    refreshStatus = 401;
    expect((await ask()).status).toBe(401);
    expect(session.user).toBeUndefined();
  });

  it.each(['offline', 503, 429] as const)('keeps the session when the refresh answers %s', async (status) => {
    refreshStatus = status;
    expect((await ask()).status).toBe(401);
    expect(session.user).toBe(user);
  });

  it('does not ask for a session nobody has', async () => {
    session = {};
    expect((await ask()).status).toBe(401);
    expect(refreshes()).toHaveLength(0);
  });

  it('says when signing out did not reach the server', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await endSession()).toBe(false);
  });
});
