import type {
  FameReport,
  FameScore,
  FameScoreComponent,
  FameTrend,
  Insight,
  MetricTrend,
  Milestone,
  RepositorySnapshot,
} from './types.js';

export const MILESTONE_THRESHOLDS = [
  1, 5, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000,
] as const;

const DAY_MS = 24 * 60 * 60 * 1_000;

function daysSince(value: string | null, now: Date): number | null {
  if (!value) return null;
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.floor((now.getTime() - date) / DAY_MS));
}

function freshnessScore(days: number | null): { score: number; detail: string } {
  if (days === null) return { score: 0, detail: 'No date is available.' };
  if (days <= 7) return { score: 20, detail: `Updated ${days} day${days === 1 ? '' : 's'} ago.` };
  if (days <= 30) return { score: 14, detail: `Updated ${days} days ago.` };
  if (days <= 90) return { score: 7, detail: `Updated ${days} days ago.` };
  return { score: 0, detail: `Last updated ${days} days ago.` };
}

function logarithmicScore(value: number, maximum: number, reference: number): number {
  if (value <= 0) return 0;
  return Math.min(
    maximum,
    Math.round((maximum * Math.log10(value + 1)) / Math.log10(reference + 1)),
  );
}

function scoreLabel(value: number): FameScore['label'] {
  if (value < 20) return 'Newcomer';
  if (value < 40) return 'Rising';
  if (value < 60) return 'Established';
  if (value < 80) return 'Notable';
  return 'Iconic';
}

/** Calculate an explainable 0–100 repository fame score. */
export function calculateFameScore(snapshot: RepositorySnapshot, now = new Date()): FameScore {
  const reach = logarithmicScore(snapshot.metrics.stars, 40, 1_000);
  const network = logarithmicScore(snapshot.metrics.forks, 20, 100);
  const activity = freshnessScore(daysSince(snapshot.pushedAt, now));
  const delivery = freshnessScore(daysSince(snapshot.latestRelease?.publishedAt ?? null, now));

  const components: FameScoreComponent[] = [
    {
      key: 'reach',
      label: 'Reach',
      score: reach,
      maximum: 40,
      detail: `${snapshot.metrics.stars} star${snapshot.metrics.stars === 1 ? '' : 's'} (log scaled).`,
    },
    {
      key: 'network',
      label: 'Network',
      score: network,
      maximum: 20,
      detail: `${snapshot.metrics.forks} fork${snapshot.metrics.forks === 1 ? '' : 's'} (log scaled).`,
    },
    {
      key: 'activity',
      label: 'Activity',
      score: activity.score,
      maximum: 20,
      detail: snapshot.pushedAt ? `Last push: ${activity.detail}` : 'No push date is available.',
    },
    {
      key: 'delivery',
      label: 'Delivery',
      score: delivery.score,
      maximum: 20,
      detail: snapshot.latestRelease
        ? `Latest release: ${delivery.detail}`
        : 'No published release is available.',
    },
  ];
  const value = components.reduce((total, component) => total + component.score, 0);

  return { value, label: scoreLabel(value), components };
}

function metricTrend(current: number, previous: number): MetricTrend {
  const change = current - previous;
  return {
    current,
    previous,
    change,
    percentageChange: previous === 0 ? null : Math.round((change / previous) * 10_000) / 100,
  };
}

function timestamp(value: string): number | null {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function earlierSnapshots(
  snapshot: RepositorySnapshot,
  history: readonly RepositorySnapshot[],
): RepositorySnapshot[] {
  const current = timestamp(snapshot.capturedAt);
  if (current === null) return [];
  return history
    .filter((entry) => {
      const capturedAt = timestamp(entry.capturedAt);
      return capturedAt !== null && capturedAt < current;
    })
    .sort((left, right) => Date.parse(left.capturedAt) - Date.parse(right.capturedAt));
}

/** Compare a snapshot with the oldest available observation from the preceding 90 days. */
export function calculateTrend(
  snapshot: RepositorySnapshot,
  history: readonly RepositorySnapshot[],
): FameTrend {
  const currentTime = timestamp(snapshot.capturedAt);
  if (currentTime === null) {
    return {
      available: false,
      daysCovered: 0,
      comparedAt: null,
      stars: null,
      forks: null,
      openItems: null,
    };
  }

  const earliestEligible = earlierSnapshots(snapshot, history).find((entry) => {
    const capturedAt = timestamp(entry.capturedAt);
    return capturedAt !== null && currentTime - capturedAt <= 90 * DAY_MS;
  });

  if (!earliestEligible) {
    return {
      available: false,
      daysCovered: 0,
      comparedAt: null,
      stars: null,
      forks: null,
      openItems: null,
    };
  }

  const previousTime = timestamp(earliestEligible.capturedAt) as number;
  return {
    available: true,
    daysCovered: Math.max(1, Math.floor((currentTime - previousTime) / DAY_MS)),
    comparedAt: earliestEligible.capturedAt,
    stars: metricTrend(snapshot.metrics.stars, earliestEligible.metrics.stars),
    forks: metricTrend(snapshot.metrics.forks, earliestEligible.metrics.forks),
    openItems: metricTrend(snapshot.metrics.openItems, earliestEligible.metrics.openItems),
  };
}

function formatMilestone(threshold: number): string {
  if (threshold === 1) return '1 star';
  if (threshold >= 1_000) {
    const compact = threshold / 1_000;
    return `${compact}k stars`;
  }
  return `${threshold} stars`;
}

/** Identify reached and newly crossed star milestones. */
export function calculateMilestones(
  snapshot: RepositorySnapshot,
  history: readonly RepositorySnapshot[],
): { milestones: Milestone[]; nextMilestone: Milestone | null } {
  const previous = earlierSnapshots(snapshot, history).at(-1);
  const previousStars = previous?.metrics.stars ?? null;
  const stars = snapshot.metrics.stars;
  const milestones = MILESTONE_THRESHOLDS.map((threshold) => ({
    threshold,
    label: formatMilestone(threshold),
    reached: stars >= threshold,
    isNew: previousStars !== null && previousStars < threshold && stars >= threshold,
  }));
  const nextMilestone = milestones.find((milestone) => !milestone.reached) ?? null;
  return { milestones, nextMilestone };
}

function createInsights(
  snapshot: RepositorySnapshot,
  trend: FameTrend,
  milestones: readonly Milestone[],
  now: Date,
): Insight[] {
  const insights: Insight[] = [];
  const pushedDaysAgo = daysSince(snapshot.pushedAt, now);
  const releasedDaysAgo = daysSince(snapshot.latestRelease?.publishedAt ?? null, now);

  for (const milestone of milestones.filter((entry) => entry.isNew)) {
    insights.push({
      severity: 'success',
      title: `New milestone: ${milestone.label}`,
      message: `${snapshot.fullName} has crossed ${milestone.label}.`,
      recommendation: 'Thank your community and share the milestone where it is useful.',
    });
  }

  if (snapshot.isArchived) {
    insights.push({
      severity: 'warning',
      title: 'Repository is archived',
      message: 'GitHub marks this repository as archived and read-only.',
      recommendation:
        'Point visitors to the maintained successor or clearly document the archive status.',
    });
  }

  if (pushedDaysAgo === null || pushedDaysAgo > 90) {
    insights.push({
      severity: 'warning',
      title: 'Activity looks dormant',
      message:
        pushedDaysAgo === null
          ? 'No recent-push timestamp is available.'
          : `The default branch was last pushed ${pushedDaysAgo} days ago.`,
      recommendation:
        'Publish a maintenance update or document the project’s current support status.',
    });
  }

  if (snapshot.latestRelease === null || releasedDaysAgo === null || releasedDaysAgo > 180) {
    insights.push({
      severity: 'info',
      title: 'Release cadence could improve',
      message:
        snapshot.latestRelease === null
          ? 'No published GitHub release was found.'
          : `The latest release was published ${releasedDaysAgo ?? 'an unknown number of'} days ago.`,
      recommendation: 'Create a release when a coherent set of user-facing changes is ready.',
    });
  }

  if (snapshot.metrics.openItems >= 50) {
    insights.push({
      severity: 'warning',
      title: 'Open-item backlog is high',
      message: `GitHub currently reports ${snapshot.metrics.openItems} open issues and pull requests combined.`,
      recommendation: 'Triage labels, close stale items, and identify a small set of next actions.',
    });
  }

  if (trend.available && trend.stars && trend.stars.change > 0) {
    insights.push({
      severity: 'success',
      title: 'Star growth is positive',
      message: `Stars increased by ${trend.stars.change} over ${trend.daysCovered} day${trend.daysCovered === 1 ? '' : 's'}.`,
      recommendation: null,
    });
  }

  if (insights.length === 0) {
    insights.push({
      severity: 'info',
      title: 'Tracking has started',
      message: 'Run fame-handler again over time to unlock trend and milestone insights.',
      recommendation: null,
    });
  }

  return insights;
}

/** Produce a complete report without writing to disk or calling the network. */
export function createFameReport(
  snapshot: RepositorySnapshot,
  history: readonly RepositorySnapshot[] = [],
  now = new Date(),
): FameReport {
  const score = calculateFameScore(snapshot, now);
  const trend = calculateTrend(snapshot, history);
  const { milestones, nextMilestone } = calculateMilestones(snapshot, history);

  return {
    snapshot,
    score,
    trend,
    milestones,
    nextMilestone,
    insights: createInsights(snapshot, trend, milestones, now),
    generatedAt: now.toISOString(),
  };
}
