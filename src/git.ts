import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { InvalidRepositoryError } from './errors.js';
import { parseRepositoryRef } from './repository.js';
import type { RepositoryRef } from './types.js';

const execFileAsync = promisify(execFile);

/** Resolve the `origin` remote for CLI and compatibility-wrapper use. */
export async function resolveCurrentGitRepository(): Promise<RepositoryRef> {
  try {
    const { stdout } = await execFileAsync('git', ['remote', 'get-url', 'origin']);
    return parseRepositoryRef(stdout);
  } catch (error) {
    if (error instanceof InvalidRepositoryError) throw error;
    throw new InvalidRepositoryError(
      'No GitHub repository was supplied and the current directory has no parseable origin remote.',
    );
  }
}
