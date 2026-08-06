import { afterEach, describe, expect, it, vi } from 'vitest';

const mocked = vi.hoisted(() => ({
  resolveCurrentGitRepository: vi.fn(),
  createFameTracker: vi.fn(),
}));

vi.mock('../src/git.js', () => ({
  resolveCurrentGitRepository: mocked.resolveCurrentGitRepository,
}));
vi.mock('../src/tracker.js', () => ({ createFameTracker: mocked.createFameTracker }));

import {
  celebrateStar,
  fameScore,
  howToHandleFame,
  showConfetti,
  trackGithubFame,
} from '../src/legacy.js';
import { makeSnapshot } from './fixtures.js';

afterEach(() => {
  vi.restoreAllMocks();
  mocked.resolveCurrentGitRepository.mockReset();
  mocked.createFameTracker.mockReset();
});

describe('legacy compatibility wrappers', () => {
  it('keeps the celebratory helpers available with UTF-8 output', () => {
    const output = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    celebrateStar();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    howToHandleFame();
    vi.spyOn(Math, 'random').mockReturnValue(1);
    howToHandleFame();
    showConfetti();
    showConfetti('Custom milestone');
    expect(output).toHaveBeenCalledWith(expect.stringContaining('🌟 CONGRATULATIONS 🌟'));
    expect(output).toHaveBeenCalledWith(expect.stringContaining('Fame Tip'));
    expect(output).toHaveBeenCalledWith(expect.stringContaining('You did something awesome!'));
    expect(output).toHaveBeenCalledWith(expect.stringContaining('Custom milestone'));
  });

  it.each([
    [0, 0, 0, 'Undiscovered Genius'],
    [1, 0, 0, 'Rising Indie Dev'],
    [3, 1, 2, 'Open Source Rockstar'],
    [20, 10, 10, 'Certified GitHub Celebrity'],
  ])('preserves legacy score band %#', (stars, forks, issues, title) => {
    expect(fameScore(stars, forks, issues)).toContain(title);
  });

  it('tracks through the new SDK and formats a compatibility summary', async () => {
    const output = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    mocked.resolveCurrentGitRepository.mockResolvedValue({ owner: 'octo', repo: 'hello-world' });
    mocked.createFameTracker.mockReturnValue({
      report: vi.fn(async () => ({
        snapshot: makeSnapshot(),
        score: { value: 42, label: 'Established' },
      })),
    });
    await trackGithubFame();
    expect(mocked.createFameTracker).toHaveBeenCalledOnce();
    expect(output).toHaveBeenCalledWith(expect.stringContaining('Tracking GitHub repo'));
    expect(output).toHaveBeenCalledWith('42/100 (Established)');
  });

  it('keeps legacy failures non-throwing and visible', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocked.resolveCurrentGitRepository.mockRejectedValue(new Error('not a repository'));
    await expect(trackGithubFame()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('❌ Error fetching GitHub data: not a repository');
    mocked.resolveCurrentGitRepository.mockRejectedValue('unexpected');
    await trackGithubFame();
    expect(error).toHaveBeenCalledWith(
      '❌ Error fetching GitHub data: Unexpected tracking failure.',
    );
  });
});
