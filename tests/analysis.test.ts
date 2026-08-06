import { describe, expect, it } from 'vitest';

import {
  calculateFameScore,
  calculateMilestones,
  calculateTrend,
  createFameReport,
} from '../src/index.js';
import { makeSnapshot } from './fixtures.js';

const now = new Date('2026-02-01T00:00:00.000Z');

describe('fame analysis', () => {
  it('calculates visible score components and labels', () => {
    const score = calculateFameScore(makeSnapshot({ stars: 1_000, forks: 100 }), now);
    expect(score.value).toBe(100);
    expect(score.label).toBe('Iconic');
    expect(score.components.map((component) => component.score)).toEqual([40, 20, 20, 20]);
  });

  it.each([
    [1, 20],
    [7, 20],
    [30, 14],
    [90, 7],
    [91, 0],
  ])('uses the documented activity freshness tier at %i days', (days, expected) => {
    const date = new Date(now.getTime() - days * 86_400_000).toISOString();
    const score = calculateFameScore(makeSnapshot({ pushedAt: date, releasedAt: date }), now);
    expect(score.components[2]?.score).toBe(expected);
    expect(score.components[3]?.score).toBe(expected);
  });

  it('keeps unavailable release data at zero without throwing', () => {
    const score = calculateFameScore(makeSnapshot({ releasedAt: null }), now);
    expect(score.components[3]).toMatchObject({
      score: 0,
      detail: 'No published release is available.',
    });
  });

  it('calculates trends over the oldest observation inside 90 days', () => {
    const current = makeSnapshot({
      capturedAt: '2026-02-01T00:00:00.000Z',
      stars: 15,
      forks: 3,
      openItems: 2,
    });
    const outsideWindow = makeSnapshot({ capturedAt: '2025-10-01T00:00:00.000Z', stars: 1 });
    const baseline = makeSnapshot({
      capturedAt: '2026-01-02T00:00:00.000Z',
      stars: 10,
      forks: 1,
      openItems: 8,
    });
    const later = makeSnapshot({
      capturedAt: '2026-01-25T00:00:00.000Z',
      stars: 14,
      forks: 2,
      openItems: 4,
    });

    expect(calculateTrend(current, [outsideWindow, later, baseline])).toMatchObject({
      available: true,
      daysCovered: 30,
      comparedAt: baseline.capturedAt,
      stars: { change: 5, percentageChange: 50 },
      forks: { change: 2, percentageChange: 200 },
      openItems: { change: -6, percentageChange: -75 },
    });
  });

  it('reports no trend when there is no comparable observation', () => {
    const current = makeSnapshot({ capturedAt: '2026-02-01T00:00:00.000Z' });
    expect(
      calculateTrend(current, [makeSnapshot({ capturedAt: '2025-10-01T00:00:00.000Z' })]),
    ).toMatchObject({
      available: false,
      stars: null,
    });
  });

  it('handles invalid timestamps and zero-valued metrics safely', () => {
    const invalid = makeSnapshot({
      capturedAt: 'not-a-date',
      stars: 0,
      forks: 0,
      pushedAt: null,
      releasedAt: null,
    });
    expect(calculateTrend(invalid, [])).toMatchObject({ available: false, daysCovered: 0 });
    expect(calculateFameScore(invalid, now)).toMatchObject({ value: 0, label: 'Newcomer' });
  });

  it('covers all score labels and singular metric descriptions', () => {
    const singular = calculateFameScore(makeSnapshot({ stars: 1, forks: 1 }), now);
    expect(singular.components[0]?.detail).toContain('1 star (');
    expect(singular.components[1]?.detail).toContain('1 fork (');
    expect(
      calculateFameScore(makeSnapshot({ stars: 1_000, forks: 0, releasedAt: null }), now),
    ).toMatchObject({
      value: 60,
      label: 'Notable',
    });
  });

  it('marks only crossed milestones as new and gives the next target', () => {
    const previous = makeSnapshot({ capturedAt: '2026-01-30T00:00:00.000Z', stars: 4 });
    const current = makeSnapshot({ capturedAt: '2026-01-31T00:00:00.000Z', stars: 10 });
    const result = calculateMilestones(current, [previous]);
    expect(
      result.milestones
        .filter((milestone) => milestone.isNew)
        .map((milestone) => milestone.threshold),
    ).toEqual([5, 10]);
    expect(result.nextMilestone).toMatchObject({ threshold: 25 });
    expect(calculateMilestones(current, []).milestones.some((milestone) => milestone.isNew)).toBe(
      false,
    );
    expect(calculateMilestones(makeSnapshot({ stars: 100_000 }), []).nextMilestone).toBeNull();
  });

  it('creates dormancy, release, backlog, archive, growth, and milestone insights', () => {
    const previous = makeSnapshot({ capturedAt: '2026-01-01T00:00:00.000Z', stars: 4 });
    const current = makeSnapshot({
      capturedAt: '2026-02-01T00:00:00.000Z',
      stars: 10,
      openItems: 50,
      pushedAt: '2025-09-01T00:00:00.000Z',
      releasedAt: null,
      isArchived: true,
    });
    const report = createFameReport(current, [previous], now);
    expect(report.insights.map((insight) => insight.title)).toEqual(
      expect.arrayContaining([
        'New milestone: 5 stars',
        'Repository is archived',
        'Activity looks dormant',
        'Release cadence could improve',
        'Open-item backlog is high',
        'Star growth is positive',
      ]),
    );
  });

  it('uses a tracking insight for an otherwise healthy first report', () => {
    const report = createFameReport(makeSnapshot(), [], now);
    expect(report.insights).toEqual([
      expect.objectContaining({ title: 'Tracking has started', severity: 'info' }),
    ]);
  });

  it('handles absent push dates and a non-growing available trend', () => {
    const previous = makeSnapshot({ capturedAt: '2026-01-20T00:00:00.000Z', stars: 10 });
    const report = createFameReport(
      makeSnapshot({ capturedAt: '2026-02-01T00:00:00.000Z', stars: 10, pushedAt: null }),
      [previous],
      now,
    );
    expect(report.insights.map((insight) => insight.title)).toContain('Activity looks dormant');
    expect(report.insights.map((insight) => insight.title)).not.toContain(
      'Star growth is positive',
    );
  });

  it('handles a release with an unknown publication date', () => {
    const snapshot = makeSnapshot();
    if (snapshot.latestRelease) snapshot.latestRelease.publishedAt = null;
    const report = createFameReport(snapshot, [], now);
    expect(report.insights).toEqual(
      expect.arrayContaining([expect.objectContaining({ title: 'Release cadence could improve' })]),
    );
  });
});
