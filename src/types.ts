/** A GitHub repository identity. */
export interface RepositoryRef {
  owner: string;
  repo: string;
}

/** The most recent published GitHub release, when the repository has one. */
export interface LatestRelease {
  tagName: string;
  name: string | null;
  url: string;
  publishedAt: string | null;
  isPrerelease: boolean;
}

/** A normalized, serializable snapshot of a repository's public metadata. */
export interface RepositorySnapshot {
  repository: RepositoryRef;
  fullName: string;
  description: string | null;
  url: string;
  homepage: string | null;
  isPrivate: boolean;
  isArchived: boolean;
  defaultBranch: string;
  createdAt: string;
  updatedAt: string;
  pushedAt: string | null;
  capturedAt: string;
  metrics: {
    stars: number;
    forks: number;
    subscribers: number;
    /** GitHub's aggregate `open_issues_count` field, which can include pull requests. */
    openItems: number;
  };
  languages: Record<string, number>;
  primaryLanguage: string | null;
  latestRelease: LatestRelease | null;
  rateLimit: GitHubRateLimit | null;
}

export interface GitHubRateLimit {
  remaining: number | null;
  limit: number | null;
  resetsAt: string | null;
}

export interface FameScoreComponent {
  key: 'reach' | 'network' | 'activity' | 'delivery';
  label: string;
  score: number;
  maximum: number;
  detail: string;
}

export interface FameScore {
  value: number;
  label: 'Newcomer' | 'Rising' | 'Established' | 'Notable' | 'Iconic';
  components: FameScoreComponent[];
}

export interface MetricTrend {
  current: number;
  previous: number;
  change: number;
  percentageChange: number | null;
}

export interface FameTrend {
  available: boolean;
  daysCovered: number;
  comparedAt: string | null;
  stars: MetricTrend | null;
  forks: MetricTrend | null;
  openItems: MetricTrend | null;
}

export interface Milestone {
  threshold: number;
  label: string;
  reached: boolean;
  isNew: boolean;
}

export interface Insight {
  severity: 'success' | 'info' | 'warning';
  title: string;
  message: string;
  recommendation: string | null;
}

export interface FameReport {
  snapshot: RepositorySnapshot;
  score: FameScore;
  trend: FameTrend;
  milestones: Milestone[];
  nextMilestone: Milestone | null;
  insights: Insight[];
  generatedAt: string;
}

export interface HistoryStore {
  read(repository: RepositoryRef): Promise<RepositorySnapshot[]>;
  append(snapshot: RepositorySnapshot): Promise<void>;
}

/** Advanced hook for providing a custom source of repository snapshots. */
export interface RepositoryDataSource {
  getSnapshot(repository: RepositoryRef): Promise<RepositorySnapshot>;
}

export interface FameTrackerOptions {
  /** GitHub fine-grained personal access token. The SDK never reads environment variables. */
  token?: string;
  /** GitHub Enterprise Server REST API URL, for example `https://github.example/api/v3`. */
  baseUrl?: string;
  userAgent?: string;
  requestTimeoutMs?: number;
  maxRetries?: number;
  /** Advanced: inject a source for tests or a different GitHub-compatible provider. */
  dataSource?: RepositoryDataSource;
}

export interface ReportOptions {
  history?: readonly RepositorySnapshot[];
  now?: Date;
}
