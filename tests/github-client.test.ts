import { describe, expect, it, vi } from 'vitest';

import { GitHubClient } from '../src/index.js';
import { retryWhileAllowed, silenceOctokitLog } from '../src/github-client.js';
import type { FameHandlerError } from '../src/index.js';

interface RestMethods {
  get: (...arguments_: unknown[]) => Promise<unknown>;
  listLanguages: (...arguments_: unknown[]) => Promise<unknown>;
  getLatestRelease: (...arguments_: unknown[]) => Promise<unknown>;
}

function repositoryMethods(client: GitHubClient): RestMethods {
  return (client as unknown as { octokit: { rest: { repos: RestMethods } } }).octokit.rest.repos;
}

function repositoryResponse() {
  return {
    data: {
      full_name: 'octo/hello-world',
      description: 'Repository description',
      html_url: 'https://github.com/octo/hello-world',
      homepage: null,
      private: true,
      archived: false,
      default_branch: 'main',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      pushed_at: '2026-01-30T00:00:00Z',
      stargazers_count: 8,
      forks_count: 2,
      subscribers_count: 1,
      open_issues_count: 3,
    },
    headers: {
      'x-ratelimit-limit': '5000',
      'x-ratelimit-remaining': '4999',
      'x-ratelimit-reset': '1769907600',
    },
  };
}

describe('GitHubClient', () => {
  it('normalizes serial GitHub responses into a snapshot', async () => {
    const client = new GitHubClient({ token: 'test-token', requestTimeoutMs: 1, maxRetries: 0 });
    const repos = repositoryMethods(client);
    const get = vi.spyOn(repos, 'get').mockResolvedValue(repositoryResponse());
    const languages = vi.spyOn(repos, 'listLanguages').mockResolvedValue({
      data: { JavaScript: 10, TypeScript: 100 },
      headers: {},
    });
    const release = vi.spyOn(repos, 'getLatestRelease').mockResolvedValue({
      data: {
        tag_name: 'v1.0.0',
        name: 'Version 1',
        html_url: 'https://github.com/octo/hello-world/releases/tag/v1.0.0',
        published_at: '2026-01-20T00:00:00Z',
        prerelease: false,
      },
      headers: {},
    });

    const snapshot = await client.getSnapshot({ owner: 'octo', repo: 'hello-world' });
    expect(snapshot).toMatchObject({
      fullName: 'octo/hello-world',
      isPrivate: true,
      primaryLanguage: 'TypeScript',
      metrics: { stars: 8, forks: 2, subscribers: 1, openItems: 3 },
      latestRelease: { tagName: 'v1.0.0' },
      rateLimit: { limit: 5000, remaining: 4999 },
    });
    expect(get).toHaveBeenCalledBefore(languages);
    expect(languages).toHaveBeenCalledBefore(release);
  });

  it('accepts a missing release as valid repository data', async () => {
    const client = new GitHubClient();
    const repos = repositoryMethods(client);
    vi.spyOn(repos, 'get').mockResolvedValue(repositoryResponse());
    vi.spyOn(repos, 'listLanguages').mockResolvedValue({ data: {}, headers: {} });
    vi.spyOn(repos, 'getLatestRelease').mockRejectedValue(
      Object.assign(new Error('missing'), { status: 404 }),
    );
    await expect(client.getSnapshot({ owner: 'octo', repo: 'hello-world' })).resolves.toMatchObject(
      {
        latestRelease: null,
        primaryLanguage: null,
      },
    );
  });

  it('maps API failures to typed errors', async () => {
    const client = new GitHubClient();
    const repos = repositoryMethods(client);
    vi.spyOn(repos, 'get').mockRejectedValue(
      Object.assign(new Error('no access'), { status: 401 }),
    );
    await expect(client.getSnapshot({ owner: 'octo', repo: 'hello-world' })).rejects.toMatchObject({
      code: 'AUTHENTICATION_FAILED',
    } satisfies Partial<FameHandlerError>);
  });

  it('does not hide a latest-release API error other than 404', async () => {
    const client = new GitHubClient();
    const repos = repositoryMethods(client);
    vi.spyOn(repos, 'get').mockResolvedValue(repositoryResponse());
    vi.spyOn(repos, 'listLanguages').mockResolvedValue({ data: {}, headers: {} });
    vi.spyOn(repos, 'getLatestRelease').mockRejectedValue(
      Object.assign(new Error('limited'), { status: 429 }),
    );
    await expect(client.getSnapshot({ owner: 'octo', repo: 'hello-world' })).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
  });

  it('validates client retry and timeout settings', () => {
    expect(() => new GitHubClient({ requestTimeoutMs: 0 })).toThrow(RangeError);
    expect(() => new GitHubClient({ maxRetries: -1 })).toThrow(RangeError);
  });

  it('uses silent logging and bounded rate-limit retry policy', () => {
    expect(silenceOctokitLog()).toBeUndefined();
    expect(retryWhileAllowed(2, 1, {}, {}, 0)).toBe(true);
    expect(retryWhileAllowed(2, 1, {}, {}, 2)).toBe(false);
    expect(
      () => new GitHubClient({ baseUrl: 'https://github.example/api/v3', userAgent: 'test-agent' }),
    ).not.toThrow();
  });
});
