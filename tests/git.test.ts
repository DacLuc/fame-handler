import { describe, expect, it } from 'vitest';

import { resolveCurrentGitRepository } from '../src/git.js';

describe('current Git repository resolution', () => {
  it('reads and parses the origin remote without shell interpolation', async () => {
    await expect(resolveCurrentGitRepository()).resolves.toEqual({
      owner: 'DacLuc',
      repo: 'fame-handler',
    });
  });
});
