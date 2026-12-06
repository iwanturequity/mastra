import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockLoadCredentials = vi.fn();
const mockTryRefreshToken = vi.fn();

vi.mock('./credentials.js', () => ({
  loadCredentials: mockLoadCredentials,
  tryRefreshToken: mockTryRefreshToken,
}));

const savedCredentials = {
  token: 'session-token',
  refreshToken: 'refresh-token',
  user: { id: 'u1', email: 'user@test.com', firstName: 'A', lastName: 'B' },
  organizationId: 'org-1',
};

function response(status: number): Response {
  return new Response(null, { status });
}

function authorizationOf(call: unknown[]): string | null {
  const [input, init] = call as [string | Request, RequestInit | undefined];
  if (input instanceof Request) return input.headers.get('Authorization');
  return new Headers(init?.headers).get('Authorization');
}

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('throwApiError', () => {
  it('reports an expired session on 401 for a saved login', async () => {
    vi.stubEnv('MASTRA_API_TOKEN', '');
    const { throwApiError, SESSION_EXPIRED_MESSAGE } = await import('./client.js');

    expect(() => throwApiError('Failed to list projects', 401)).toThrow(SESSION_EXPIRED_MESSAGE);
  });

  it('reports a rejected MASTRA_API_TOKEN on 401 instead of an expired session', async () => {
    vi.stubEnv('MASTRA_API_TOKEN', 'sk_revoked');
    const { throwApiError, API_TOKEN_REJECTED_MESSAGE } = await import('./client.js');

    expect(() => throwApiError('Failed to list projects', 401)).toThrow(API_TOKEN_REJECTED_MESSAGE);
    expect(() => throwApiError('Failed to list projects', 401)).not.toThrow(/Session expired|mastra auth login/);
  });

  it('keeps the server detail for other errors when MASTRA_API_TOKEN is set', async () => {
    vi.stubEnv('MASTRA_API_TOKEN', 'sk_valid');
    const { throwApiError } = await import('./client.js');

    expect(() => throwApiError('Failed to list projects', 403, 'No access to this project')).toThrow(
      'No access to this project',
    );
  });
});

describe('platformFetch on 401', () => {
  it('does not retry a rejected MASTRA_API_TOKEN with the saved login', async () => {
    vi.stubEnv('MASTRA_API_TOKEN', 'sk_revoked');
    mockLoadCredentials.mockResolvedValue(savedCredentials);
    mockTryRefreshToken.mockResolvedValue('refreshed-session-token');
    const fetchMock = vi.fn().mockResolvedValue(response(401));
    vi.stubGlobal('fetch', fetchMock);

    const { platformFetch, authHeaders } = await import('./client.js');
    const res = await platformFetch('http://localhost:9999/v1/server/projects', {
      headers: authHeaders('sk_revoked', 'org-1'),
    });

    expect(res.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mockTryRefreshToken).not.toHaveBeenCalled();
  });

  it('does not retry a rejected MASTRA_API_TOKEN from the typed client either', async () => {
    vi.stubEnv('MASTRA_API_TOKEN', 'sk_revoked');
    mockLoadCredentials.mockResolvedValue(savedCredentials);
    mockTryRefreshToken.mockResolvedValue('refreshed-session-token');
    const fetchMock = vi.fn().mockResolvedValue(response(401));
    vi.stubGlobal('fetch', fetchMock);

    const { createApiClient } = await import('./client.js');
    const { response: res } = await createApiClient('sk_revoked', 'org-1').GET('/v1/auth/orgs');

    expect(res.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authorizationOf(fetchMock.mock.calls[0]!)).toBe('Bearer sk_revoked');
    expect(mockTryRefreshToken).not.toHaveBeenCalled();
  });

  it('still refreshes an expired saved login and retries with the new token', async () => {
    vi.stubEnv('MASTRA_API_TOKEN', '');
    mockLoadCredentials.mockResolvedValue(savedCredentials);
    mockTryRefreshToken.mockResolvedValue('refreshed-session-token');
    const fetchMock = vi.fn().mockResolvedValueOnce(response(401)).mockResolvedValueOnce(response(200));
    vi.stubGlobal('fetch', fetchMock);

    const { platformFetch, authHeaders } = await import('./client.js');
    const res = await platformFetch('http://localhost:9999/v1/server/projects', {
      headers: authHeaders('session-token', 'org-1'),
    });

    expect(res.status).toBe(200);
    expect(mockTryRefreshToken).toHaveBeenCalledWith(savedCredentials);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(authorizationOf(fetchMock.mock.calls[1]!)).toBe('Bearer refreshed-session-token');
  });
});
