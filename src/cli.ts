#!/usr/bin/env node

import { Command, CommanderError } from 'commander';
import { pathToFileURL } from 'node:url';

import { FameHandlerError } from './errors.js';
import { resolveCurrentGitRepository } from './git.js';
import { createDefaultHistoryStore, FileHistoryStore } from './history.js';
import { renderHistory, renderReport } from './output.js';
import { parseRepositoryRef } from './repository.js';
import { createFameTracker } from './tracker.js';
import type { OutputFormat } from './output.js';
import type { FameTracker } from './tracker.js';
import type { FameTrackerOptions, HistoryStore, RepositoryRef } from './types.js';

class CliUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CliUsageError';
  }
}

interface SharedOptions {
  format: string;
  historyFile?: string;
}

interface ReportCommandOptions extends SharedOptions {
  token?: string;
  apiUrl?: string;
  history: boolean;
}

interface HistoryCommandOptions extends SharedOptions {
  days: string;
}

export interface CliDependencies {
  resolveRepository?: (reference?: string) => Promise<RepositoryRef>;
  createTracker?: (options: FameTrackerOptions) => Pick<FameTracker, 'report' | 'track'>;
  createHistoryStore?: (path?: string) => HistoryStore;
  writeStdout?: (output: string) => void;
}

function outputFormat(value: string): OutputFormat {
  if (value === 'terminal' || value === 'json' || value === 'markdown') return value;
  throw new CliUsageError('--format must be terminal, json, or markdown.');
}

function positiveDays(value: string): number {
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1) {
    throw new CliUsageError('--days must be a positive integer.');
  }
  return days;
}

async function resolveRepository(reference?: string): Promise<RepositoryRef> {
  return reference ? parseRepositoryRef(reference) : resolveCurrentGitRepository();
}

function historyStore(path?: string): FileHistoryStore {
  return path ? new FileHistoryStore(path) : createDefaultHistoryStore();
}

async function runReport(
  reference: string | undefined,
  options: ReportCommandOptions,
  dependencies: CliDependencies,
): Promise<void> {
  const repository = await (dependencies.resolveRepository ?? resolveRepository)(reference);
  const token = options.token ?? process.env.GITHUB_TOKEN;
  const tracker = (dependencies.createTracker ?? createFameTracker)({
    ...(token ? { token } : {}),
    ...(options.apiUrl ? { baseUrl: options.apiUrl } : {}),
  });
  const store = dependencies.createHistoryStore ?? historyStore;
  const report = options.history
    ? await tracker.track(repository, store(options.historyFile))
    : await tracker.report(repository);
  (dependencies.writeStdout ?? process.stdout.write.bind(process.stdout))(
    renderReport(report, outputFormat(options.format)),
  );
}

async function runHistory(
  reference: string | undefined,
  options: HistoryCommandOptions,
  dependencies: CliDependencies,
): Promise<void> {
  const repository = await (dependencies.resolveRepository ?? resolveRepository)(reference);
  const days = positiveDays(options.days);
  const earliest = Date.now() - days * 24 * 60 * 60 * 1_000;
  const store = dependencies.createHistoryStore ?? historyStore;
  const snapshots = (await store(options.historyFile).read(repository)).filter(
    (snapshot) => Date.parse(snapshot.capturedAt) >= earliest,
  );
  (dependencies.writeStdout ?? process.stdout.write.bind(process.stdout))(
    renderHistory(repository, snapshots, outputFormat(options.format)),
  );
}

/** Execute the fame-handler CLI without exiting the host process. */
export async function runCli(
  argv = process.argv,
  dependencies: CliDependencies = {},
): Promise<void> {
  const program = new Command()
    .name('fame-handler')
    .description('Read-only GitHub repository intelligence and milestone reporting.')
    .showHelpAfterError();

  program.exitOverride((error) => {
    throw new CliUsageError(error.message);
  });

  program
    .command('report [repository]')
    .description('Fetch and analyze a GitHub repository. Defaults to the current origin remote.')
    .option('-f, --format <format>', 'terminal, json, or markdown output', 'terminal')
    .option('--token <token>', 'GitHub token; defaults to GITHUB_TOKEN')
    .option('--api-url <url>', 'GitHub Enterprise Server REST API URL')
    .option('--history-file <path>', 'override the default history file')
    .option('--no-history', 'do not read or write local snapshot history')
    .action((reference, options) =>
      runReport(reference, options as ReportCommandOptions, dependencies),
    );

  program
    .command('history [repository]')
    .description('Render stored snapshots. Defaults to the current origin remote.')
    .option('-f, --format <format>', 'terminal, json, or markdown output', 'terminal')
    .option('--history-file <path>', 'override the default history file')
    .option('--days <days>', 'number of days to include', '90')
    .action((reference, options) =>
      runHistory(reference, options as HistoryCommandOptions, dependencies),
    );

  await program.parseAsync(argv);
}

export function renderCliError(error: unknown): { message: string; exitCode: number } {
  if (error instanceof CliUsageError || error instanceof CommanderError) {
    return { message: error.message, exitCode: 2 };
  }
  if (error instanceof FameHandlerError) {
    const retryHint = error.retryAfterSeconds
      ? ` Retry in ${error.retryAfterSeconds} seconds.`
      : '';
    return { message: `${error.message}${retryHint}`, exitCode: 1 };
  }
  return {
    message: error instanceof Error ? error.message : 'Unexpected failure.',
    exitCode: 1,
  };
}

async function main(): Promise<void> {
  try {
    await runCli();
  } catch (error) {
    const rendered = renderCliError(error);
    process.stderr.write(`fame-handler: ${rendered.message}\n`);
    process.exitCode = rendered.exitCode;
  }
}

const entrypoint = process.argv[1];
if (entrypoint && import.meta.url === pathToFileURL(entrypoint).href) {
  void main();
}
