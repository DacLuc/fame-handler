import { createFameReport } from './analysis.js';
import { GitHubClient } from './github-client.js';
import { InvalidRepositoryError } from './errors.js';
import { parseRepositoryRef, repositoryRefSchema } from './repository.js';
import type {
  FameReport,
  FameTrackerOptions,
  HistoryStore,
  ReportOptions,
  RepositoryRef,
  RepositorySnapshot,
} from './types.js';

function normalizeRepository(reference: RepositoryRef | string): RepositoryRef {
  if (typeof reference === 'string') return parseRepositoryRef(reference);
  const parsed = repositoryRefSchema.safeParse(reference);
  if (!parsed.success) {
    throw new InvalidRepositoryError(
      'Repository references require a valid owner and repository name.',
    );
  }
  return parsed.data;
}

/** Read-only GitHub intelligence service. It writes history only when `track` receives a store. */
export class FameTracker {
  private readonly dataSource: NonNullable<FameTrackerOptions['dataSource']>;

  constructor(options: FameTrackerOptions = {}) {
    this.dataSource = options.dataSource ?? new GitHubClient(options);
  }

  async getSnapshot(reference: RepositoryRef | string): Promise<RepositorySnapshot> {
    return this.dataSource.getSnapshot(normalizeRepository(reference));
  }

  async report(
    reference: RepositoryRef | string,
    options: ReportOptions = {},
  ): Promise<FameReport> {
    const snapshot = await this.getSnapshot(reference);
    return createFameReport(snapshot, options.history ?? [], options.now);
  }

  async track(
    reference: RepositoryRef | string,
    historyStore: HistoryStore,
    options: Omit<ReportOptions, 'history'> = {},
  ): Promise<FameReport> {
    const repository = normalizeRepository(reference);
    const history = await historyStore.read(repository);
    const snapshot = await this.dataSource.getSnapshot(repository);
    const report = createFameReport(snapshot, history, options.now);
    await historyStore.append(snapshot);
    return report;
  }
}

export function createFameTracker(options: FameTrackerOptions = {}): FameTracker {
  return new FameTracker(options);
}
