import { retry } from '@octokit/plugin-retry';
import { throttling } from '@octokit/plugin-throttling';
import { Octokit as RestOctokit } from '@octokit/rest';

import { toFameHandlerError } from './errors.js';
import type {
  FameTrackerOptions,
  GitHubRateLimit,
  LatestRelease,
  RepositoryDataSource,
  RepositoryRef,
  RepositorySnapshot,
} from './types.js';

const GITHUB_API_VERSION = '2026-03-10';
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_RETRIES = 2;
const FameOctokit = RestOctokit.plugin(retry, throttling);

function responseHeader(
  headers: Record<string, string | number | undefined>,
  name: string,
): string | null {
  const value = headers[name] ?? headers[name.toLowerCase()];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
}

function numericHeader(
  headers: Record<string, string | number | undefined>,
  name: string,
): number | null {
  const value = responseHeader(headers, name);
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function rateLimitFromHeaders(
  headers: Record<string, string | number | undefined>,
): GitHubRateLimit {
  const resetEpochSeconds = numericHeader(headers, 'x-ratelimit-reset');
  return {
    remaining: numericHeader(headers, 'x-ratelimit-remaining'),
    limit: numericHeader(headers, 'x-ratelimit-limit'),
    resetsAt: resetEpochSeconds === null ? null : new Date(resetEpochSeconds * 1_000).toISOString(),
  };
}

function primaryLanguage(languages: Record<string, number>): string | null {
  const [language] = Object.entries(languages).sort((left, right) => right[1] - left[1])[0] ?? [];
  return language ?? null;
}

function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404;
}

function validateClientOption(
  name: string,
  value: number | undefined,
  defaultValue: number,
  minimum: number,
): number {
  const normalized = value ?? defaultValue;
  if (!Number.isInteger(normalized) || normalized < minimum) {
    throw new RangeError(`${name} must be an integer greater than or equal to ${minimum}.`);
  }
  return normalized;
}

/** Internal Octokit logger used to keep machine-readable CLI output clean. */
export function silenceOctokitLog(): void {
  // Intentionally empty.
}

/** Internal throttling predicate, kept separate so its retry policy is directly testable. */
export function retryWhileAllowed(
  maxRetries: number,
  _retryAfter: number,
  _requestOptions: unknown,
  _octokit: unknown,
  retryCount: number,
): boolean {
  return retryCount < maxRetries;
}

/** GitHub REST source used by FameTracker unless a custom source is supplied. */
export class GitHubClient implements RepositoryDataSource {
  private readonly octokit: InstanceType<typeof FameOctokit>;

  constructor(options: FameTrackerOptions = {}) {
    const requestTimeoutMs = validateClientOption(
      'requestTimeoutMs',
      options.requestTimeoutMs,
      DEFAULT_TIMEOUT_MS,
      1,
    );
    const maxRetries = validateClientOption(
      'maxRetries',
      options.maxRetries,
      DEFAULT_MAX_RETRIES,
      0,
    );

    this.octokit = new FameOctokit({
      ...(options.token ? { auth: options.token } : {}),
      ...(options.baseUrl ? { baseUrl: options.baseUrl } : {}),
      userAgent: options.userAgent ?? 'fame-handler/1.0.0',
      log: {
        debug: silenceOctokitLog,
        info: silenceOctokitLog,
        warn: silenceOctokitLog,
        error: silenceOctokitLog,
      },
      request: { timeout: requestTimeoutMs },
      retry: {
        retries: maxRetries,
        doNotRetry: [400, 401, 403, 404, 422],
      },
      throttle: {
        onRateLimit: retryWhileAllowed.bind(null, maxRetries),
        onSecondaryRateLimit: retryWhileAllowed.bind(null, maxRetries),
      },
    });
  }

  async getSnapshot(repository: RepositoryRef): Promise<RepositorySnapshot> {
    const parameters = {
      owner: repository.owner,
      repo: repository.repo,
      headers: { 'X-GitHub-Api-Version': GITHUB_API_VERSION },
    };

    try {
      // Requests are intentionally serial to avoid GitHub secondary rate limits.
      const repositoryResponse = await this.octokit.rest.repos.get(parameters);
      const languagesResponse = await this.octokit.rest.repos.listLanguages(parameters);
      let latestRelease: LatestRelease | null = null;

      try {
        const releaseResponse = await this.octokit.rest.repos.getLatestRelease(parameters);
        latestRelease = {
          tagName: releaseResponse.data.tag_name,
          name: releaseResponse.data.name,
          url: releaseResponse.data.html_url,
          publishedAt: releaseResponse.data.published_at,
          isPrerelease: releaseResponse.data.prerelease,
        };
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }

      const data = repositoryResponse.data;
      const languages = languagesResponse.data;
      return {
        repository,
        fullName: data.full_name,
        description: data.description,
        url: data.html_url,
        homepage: data.homepage,
        isPrivate: data.private,
        isArchived: data.archived,
        defaultBranch: data.default_branch,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
        pushedAt: data.pushed_at,
        capturedAt: new Date().toISOString(),
        metrics: {
          stars: data.stargazers_count,
          forks: data.forks_count,
          subscribers: data.subscribers_count,
          openItems: data.open_issues_count,
        },
        languages,
        primaryLanguage: primaryLanguage(languages),
        latestRelease,
        rateLimit: rateLimitFromHeaders(repositoryResponse.headers),
      };
    } catch (error) {
      throw toFameHandlerError(error);
    }
  }
}
