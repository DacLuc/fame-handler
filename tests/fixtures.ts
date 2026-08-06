import type { RepositorySnapshot } from '../src/types.js';

export interface SnapshotOptions {
  capturedAt?: string;
  stars?: number;
  forks?: number;
  subscribers?: number;
  openItems?: number;
  pushedAt?: string | null;
  releasedAt?: string | null;
  isArchived?: boolean;
  repository?: { owner: string; repo: string };
}

export function makeSnapshot(options: SnapshotOptions = {}): RepositorySnapshot {
  const repository = options.repository ?? { owner: 'octo', repo: 'hello-world' };
  const releasedAt =
    options.releasedAt === undefined ? '2026-01-25T00:00:00.000Z' : options.releasedAt;
  return {
    repository,
    fullName: `${repository.owner}/${repository.repo}`,
    description: 'A useful test repository.',
    url: `https://github.com/${repository.owner}/${repository.repo}`,
    homepage: null,
    isPrivate: false,
    isArchived: options.isArchived ?? false,
    defaultBranch: 'main',
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2026-01-30T00:00:00.000Z',
    pushedAt: options.pushedAt === undefined ? '2026-01-28T00:00:00.000Z' : options.pushedAt,
    capturedAt: options.capturedAt ?? '2026-01-31T00:00:00.000Z',
    metrics: {
      stars: options.stars ?? 10,
      forks: options.forks ?? 2,
      subscribers: options.subscribers ?? 3,
      openItems: options.openItems ?? 4,
    },
    languages: { TypeScript: 100, JavaScript: 10 },
    primaryLanguage: 'TypeScript',
    latestRelease:
      releasedAt === null
        ? null
        : {
            tagName: 'v1.0.0',
            name: '1.0.0',
            url: 'https://github.com/octo/hello-world/releases/tag/v1.0.0',
            publishedAt: releasedAt,
            isPrerelease: false,
          },
    rateLimit: { remaining: 59, limit: 60, resetsAt: '2026-01-31T01:00:00.000Z' },
  };
}
