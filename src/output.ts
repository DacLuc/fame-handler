import pc from 'picocolors';

import { calculateFameScore } from './analysis.js';
import { repositoryLabel } from './repository.js';
import type { FameReport, RepositoryRef, RepositorySnapshot } from './types.js';

export type OutputFormat = 'terminal' | 'json' | 'markdown';

function compactNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function signed(value: number): string {
  return `${value > 0 ? '+' : ''}${compactNumber(value)}`;
}

function displayDate(value: string | null): string {
  return value ? value.slice(0, 10) : '—';
}

function escapeMarkdown(value: string): string {
  return value.replaceAll('|', '\\|').replaceAll('\n', ' ');
}

function terminalReport(report: FameReport): string {
  const { snapshot, score } = report;
  const lines = [
    pc.bold(pc.cyan(`fame-handler report · ${snapshot.fullName}`)),
    snapshot.description ?? pc.dim('No repository description.'),
    '',
    `${pc.bold('Fame score')} ${pc.yellow(`${score.value}/100`)} · ${score.label}`,
    ...score.components.map(
      (component) =>
        `  ${component.label.padEnd(9)} ${String(component.score).padStart(2)}/${component.maximum}  ${pc.dim(component.detail)}`,
    ),
    '',
    `${pc.bold('Metrics')}  ${compactNumber(snapshot.metrics.stars)} stars · ${compactNumber(snapshot.metrics.forks)} forks · ${compactNumber(snapshot.metrics.subscribers)} subscribers · ${compactNumber(snapshot.metrics.openItems)} open items`,
    `${pc.bold('Repository')} ${snapshot.primaryLanguage ?? 'No primary language'} · pushed ${displayDate(snapshot.pushedAt)} · release ${snapshot.latestRelease?.tagName ?? 'none'}`,
  ];

  if (
    report.trend.available &&
    report.trend.stars &&
    report.trend.forks &&
    report.trend.openItems
  ) {
    lines.push(
      `${pc.bold('Trend')}      ${signed(report.trend.stars.change)} stars · ${signed(report.trend.forks.change)} forks · ${signed(report.trend.openItems.change)} open items over ${report.trend.daysCovered}d`,
    );
  } else {
    lines.push(`${pc.bold('Trend')}      ${pc.dim('Run again over time to compare growth.')}`);
  }

  if (report.nextMilestone) {
    lines.push(`${pc.bold('Next')}       ${report.nextMilestone.label}`);
  }

  const newMilestones = report.milestones.filter((milestone) => milestone.isNew);
  if (newMilestones.length > 0) {
    lines.push(
      `${pc.bold('Milestones')} ${newMilestones.map((milestone) => milestone.label).join(', ')}`,
    );
  }

  lines.push('', pc.bold('Insights'));
  for (const insight of report.insights) {
    const prefix =
      insight.severity === 'success'
        ? pc.green('✓')
        : insight.severity === 'warning'
          ? pc.yellow('!')
          : pc.cyan('•');
    lines.push(`${prefix} ${pc.bold(insight.title)} — ${insight.message}`);
    if (insight.recommendation) lines.push(`  ${pc.dim(insight.recommendation)}`);
  }

  return `${lines.join('\n')}\n`;
}

function markdownReport(report: FameReport): string {
  const { snapshot, score } = report;
  const lines = [
    `# fame-handler report: ${escapeMarkdown(snapshot.fullName)}`,
    '',
    snapshot.description ? escapeMarkdown(snapshot.description) : '_No repository description._',
    '',
    `**Fame score:** ${score.value}/100 — ${score.label}`,
    '',
    '| Component | Score | Detail |',
    '| --- | ---: | --- |',
    ...score.components.map(
      (component) =>
        `| ${component.label} | ${component.score}/${component.maximum} | ${escapeMarkdown(component.detail)} |`,
    ),
    '',
    '| Stars | Forks | Subscribers | Open items | Primary language | Latest release |',
    '| ---: | ---: | ---: | ---: | --- | --- |',
    `| ${compactNumber(snapshot.metrics.stars)} | ${compactNumber(snapshot.metrics.forks)} | ${compactNumber(snapshot.metrics.subscribers)} | ${compactNumber(snapshot.metrics.openItems)} | ${snapshot.primaryLanguage ?? '—'} | ${snapshot.latestRelease?.tagName ?? '—'} |`,
    '',
    '## Trend',
    '',
  ];

  if (
    report.trend.available &&
    report.trend.stars &&
    report.trend.forks &&
    report.trend.openItems
  ) {
    lines.push(
      `${signed(report.trend.stars.change)} stars, ${signed(report.trend.forks.change)} forks, and ${signed(report.trend.openItems.change)} open items over ${report.trend.daysCovered} days.`,
    );
  } else {
    lines.push('Not available yet; collect at least two snapshots within 90 days.');
  }

  if (report.nextMilestone) {
    lines.push('', `**Next milestone:** ${report.nextMilestone.label}`);
  }

  lines.push('', '## Insights', '');
  for (const insight of report.insights) {
    lines.push(`- **${escapeMarkdown(insight.title)}:** ${escapeMarkdown(insight.message)}`);
    if (insight.recommendation)
      lines.push(`  - Recommendation: ${escapeMarkdown(insight.recommendation)}`);
  }
  return `${lines.join('\n')}\n`;
}

export function renderReport(report: FameReport, format: OutputFormat): string {
  if (format === 'json') return `${JSON.stringify(report, null, 2)}\n`;
  if (format === 'markdown') return markdownReport(report);
  return terminalReport(report);
}

function terminalHistory(
  repository: RepositoryRef,
  snapshots: readonly RepositorySnapshot[],
): string {
  const lines = [pc.bold(pc.cyan(`fame-handler history · ${repositoryLabel(repository)}`)), ''];
  if (snapshots.length === 0) {
    lines.push('No snapshots recorded yet. Run `fame-handler report` to begin tracking.');
    return `${lines.join('\n')}\n`;
  }

  lines.push('Date         Stars  Forks  Open  Score');
  for (const snapshot of snapshots) {
    const score = calculateFameScore(snapshot);
    lines.push(
      `${displayDate(snapshot.capturedAt)}  ${String(snapshot.metrics.stars).padStart(5)}  ${String(snapshot.metrics.forks).padStart(5)}  ${String(snapshot.metrics.openItems).padStart(4)}  ${String(score.value).padStart(3)}`,
    );
  }
  return `${lines.join('\n')}\n`;
}

function markdownHistory(
  repository: RepositoryRef,
  snapshots: readonly RepositorySnapshot[],
): string {
  const lines = [
    `# fame-handler history: ${escapeMarkdown(repositoryLabel(repository))}`,
    '',
    '| Date | Stars | Forks | Open items | Score |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...snapshots.map((snapshot) => {
      const score = calculateFameScore(snapshot);
      return `| ${displayDate(snapshot.capturedAt)} | ${snapshot.metrics.stars} | ${snapshot.metrics.forks} | ${snapshot.metrics.openItems} | ${score.value} |`;
    }),
  ];
  if (snapshots.length === 0) lines.push('| — | — | — | — | — |');
  return `${lines.join('\n')}\n`;
}

export function renderHistory(
  repository: RepositoryRef,
  snapshots: readonly RepositorySnapshot[],
  format: OutputFormat,
): string {
  if (format === 'json') return `${JSON.stringify({ repository, snapshots }, null, 2)}\n`;
  if (format === 'markdown') return markdownHistory(repository, snapshots);
  return terminalHistory(repository, snapshots);
}
