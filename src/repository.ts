import { z } from 'zod';

import { InvalidRepositoryError } from './errors.js';
import type { RepositoryRef } from './types.js';

const ownerPattern = /^[A-Za-z\d](?:[A-Za-z\d-]{0,38})$/;
const repositoryPattern = /^[A-Za-z\d](?:[A-Za-z\d._-]{0,99})$/;

export const repositoryRefSchema = z.object({
  owner: z.string().regex(ownerPattern, 'owner must be a valid GitHub owner name'),
  repo: z.string().regex(repositoryPattern, 'repo must be a valid GitHub repository name'),
});

function invalidReference(value: string): InvalidRepositoryError {
  return new InvalidRepositoryError(
    `Invalid repository reference "${value}". Use owner/repo or a GitHub repository URL.`,
  );
}

/** Parse `owner/repo`, HTTPS, SSH, and `git@host:owner/repo.git` references. */
export function parseRepositoryRef(value: string): RepositoryRef {
  const input = value.trim();
  if (!input) throw invalidReference(value);

  let candidate = input;
  const sshMatch = input.match(/^(?:ssh:\/\/)?git@[^/:]+[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i);

  if (sshMatch) {
    const owner = sshMatch[1];
    const repo = sshMatch[2];
    candidate = `${owner ?? ''}/${repo ?? ''}`;
  } else if (input.includes('://')) {
    try {
      const url = new URL(input);
      candidate = url.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
    } catch {
      throw invalidReference(value);
    }
  }

  const segments = candidate.replace(/\.git$/i, '').split('/');
  if (segments.length !== 2) throw invalidReference(value);

  const result = repositoryRefSchema.safeParse({ owner: segments[0], repo: segments[1] });
  if (!result.success) throw invalidReference(value);
  return result.data;
}

export function repositoryKey(repository: RepositoryRef): string {
  return `${repository.owner.toLowerCase()}/${repository.repo.toLowerCase()}`;
}

export function repositoryLabel(repository: RepositoryRef): string {
  return `${repository.owner}/${repository.repo}`;
}
