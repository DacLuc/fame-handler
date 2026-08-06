export {
  createFameReport,
  calculateFameScore,
  calculateMilestones,
  calculateTrend,
  MILESTONE_THRESHOLDS,
} from './analysis.js';
export { FameHandlerError, HistoryStoreError, InvalidRepositoryError } from './errors.js';
export { GitHubClient } from './github-client.js';
export { createDefaultHistoryStore, FileHistoryStore } from './history.js';
export {
  celebrateStar,
  fameScore,
  howToHandleFame,
  showConfetti,
  trackGithubFame,
} from './legacy.js';
export {
  parseRepositoryRef,
  repositoryKey,
  repositoryLabel,
  repositoryRefSchema,
} from './repository.js';
export { createFameTracker, FameTracker } from './tracker.js';
export type { FameHandlerErrorCode, FameHandlerErrorOptions } from './errors.js';
export type {
  FameReport,
  FameScore,
  FameScoreComponent,
  FameTrackerOptions,
  FameTrend,
  GitHubRateLimit,
  HistoryStore,
  Insight,
  LatestRelease,
  MetricTrend,
  Milestone,
  ReportOptions,
  RepositoryDataSource,
  RepositoryRef,
  RepositorySnapshot,
} from './types.js';
