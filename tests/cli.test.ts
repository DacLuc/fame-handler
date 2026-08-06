import { CommanderError } from 'commander';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createFameReport, FameHandlerError } from '../src/index.js';
import { renderCliError, runCli } from '../src/cli.js';
import type { CliDependencies } from '../src/cli.js';
import type { HistoryStore } from '../src/types.js';
import { makeSnapshot } from './fixtures.js';

const repository = { owner: 'octo', repo: 'hello-world' };

afterEach(() => {
  delete process.env.GITHUB_TOKEN;
  vi.restoreAllMocks();
});

function dependencies(overrides: Partial<CliDependencies> = {}): {
  dependencies: CliDependencies;
  writes: string[];
} {
  const snapshot = makeSnapshot();
  const report = createFameReport(snapshot);
  const writes: string[] = [];
  const store: HistoryStore = {
    read: vi.fn(async () => [snapshot]),
    append: vi.fn(async () => undefined),
  };
  return {
    writes,
    dependencies: {
      resolveRepository: vi.fn(async () => repository),
      createHistoryStore: vi.fn(() => store),
      createTracker: vi.fn(() => ({
        report: vi.fn(async () => report),
        track: vi.fn(async () => report),
      })),
      writeStdout: (output) => writes.push(output),
      ...overrides,
    },
  };
}

describe('CLI', () => {
  it('runs a stateless report with structured output', async () => {
    const test = dependencies();
    await runCli(
      ['node', 'fame-handler', 'report', 'octo/hello-world', '--no-history', '--format', 'json'],
      test.dependencies,
    );
    expect(JSON.parse(test.writes[0] ?? '')).toMatchObject({
      score: { value: expect.any(Number) },
    });
    const tracker = test.dependencies.createTracker as ReturnType<typeof vi.fn>;
    expect(tracker).toHaveBeenCalledWith({});
  });

  it('uses persistent tracking by default and renders history', async () => {
    const reportRun = dependencies();
    await runCli(['node', 'fame-handler', 'report', 'octo/hello-world'], reportRun.dependencies);
    expect(reportRun.writes[0]).toContain('fame-handler report');

    const historyRun = dependencies();
    await runCli(
      [
        'node',
        'fame-handler',
        'history',
        'octo/hello-world',
        '--format',
        'markdown',
        '--days',
        '90',
      ],
      historyRun.dependencies,
    );
    expect(historyRun.writes[0]).toContain('# fame-handler history');
  });

  it('passes explicit token and enterprise API settings to the report tracker', async () => {
    const test = dependencies();
    await runCli(
      [
        'node',
        'fame-handler',
        'report',
        'octo/hello-world',
        '--no-history',
        '--token',
        'not-logged',
        '--api-url',
        'https://github.example/api/v3',
      ],
      test.dependencies,
    );
    const tracker = test.dependencies.createTracker as ReturnType<typeof vi.fn>;
    expect(tracker).toHaveBeenCalledWith({
      token: 'not-logged',
      baseUrl: 'https://github.example/api/v3',
    });
  });

  it('uses GITHUB_TOKEN and supports default repository resolution paths', async () => {
    process.env.GITHUB_TOKEN = 'environment-token';
    const test = dependencies();
    delete test.dependencies.resolveRepository;
    await runCli(
      ['node', 'fame-handler', 'report', 'octo/hello-world', '--no-history'],
      test.dependencies,
    );
    const tracker = test.dependencies.createTracker as ReturnType<typeof vi.fn>;
    expect(tracker).toHaveBeenCalledWith({ token: 'environment-token' });
  });

  it('uses the default history-file resolver for an explicit safe temporary file', async () => {
    const output = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    await runCli([
      'node',
      'fame-handler',
      'history',
      'octo/hello-world',
      '--history-file',
      'tests/.history-does-not-exist.json',
    ]);
    expect(output).toHaveBeenCalledWith(expect.stringContaining('No snapshots recorded yet'));
  });

  it('rejects invalid output and day values as usage errors', async () => {
    await expect(
      runCli(
        ['node', 'fame-handler', 'report', 'octo/hello-world', '--format', 'xml'],
        dependencies().dependencies,
      ),
    ).rejects.toThrow('--format must be terminal, json, or markdown');
    await expect(
      runCli(
        ['node', 'fame-handler', 'history', 'octo/hello-world', '--days', '0'],
        dependencies().dependencies,
      ),
    ).rejects.toThrow('--days must be a positive integer');
  });

  it('renders usage, typed operational, and unknown CLI errors safely', () => {
    expect(renderCliError(new CommanderError(1, 'bad', '--bad'))).toEqual({
      message: '--bad',
      exitCode: 2,
    });
    expect(
      renderCliError(
        new FameHandlerError('limited', { code: 'RATE_LIMITED', retryAfterSeconds: 20 }),
      ),
    ).toEqual({ message: 'limited Retry in 20 seconds.', exitCode: 1 });
    expect(renderCliError(new Error('unknown'))).toEqual({ message: 'unknown', exitCode: 1 });
    expect(renderCliError({})).toEqual({ message: 'Unexpected failure.', exitCode: 1 });
  });

  it('converts Commander parsing failures to a usage error', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    await expect(
      runCli(['node', 'fame-handler', 'unknown'], dependencies().dependencies),
    ).rejects.toThrow('unknown command');
    expect(stderr).toHaveBeenCalledWith(expect.stringContaining("unknown command 'unknown'"));
  });
});
