import { describe, expect, it } from 'vitest';

import { createFameReport } from '../src/index.js';
import { renderHistory, renderReport } from '../src/output.js';
import { makeSnapshot } from './fixtures.js';

describe('report renderers', () => {
  const snapshot = makeSnapshot();
  const report = createFameReport(snapshot, [], new Date('2026-02-01T00:00:00.000Z'));

  it('renders safe JSON without terminal formatting', () => {
    const output = renderReport(report, 'json');
    expect(JSON.parse(output)).toMatchObject({ snapshot: { fullName: 'octo/hello-world' } });
    expect(output).not.toContain('\u001B[');
  });

  it('renders a readable terminal report and markdown report', () => {
    expect(renderReport(report, 'terminal')).toContain('fame-handler report · octo/hello-world');
    expect(renderReport(report, 'markdown')).toContain('| Component | Score | Detail |');
  });

  it('renders growth, milestones, optional fields, and markdown-escaped text', () => {
    const previous = makeSnapshot({
      capturedAt: '2026-01-01T00:00:00.000Z',
      stars: 4,
      forks: 0,
      openItems: 5,
    });
    const growing = makeSnapshot({
      capturedAt: '2026-02-01T00:00:00.000Z',
      stars: 5,
      forks: 1,
      openItems: 3,
      pushedAt: null,
    });
    growing.description = 'A | description\nwith a second line';
    const growingReport = createFameReport(
      growing,
      [previous],
      new Date('2026-02-01T00:00:00.000Z'),
    );
    expect(renderReport(growingReport, 'terminal')).toContain('Milestones');
    expect(renderReport(growingReport, 'terminal')).toContain('+1 stars');
    expect(renderReport(growingReport, 'markdown')).toContain(
      'A \\| description with a second line',
    );
  });

  it('renders empty and populated histories in every format', () => {
    expect(renderHistory(snapshot.repository, [], 'terminal')).toContain(
      'No snapshots recorded yet',
    );
    expect(renderHistory(snapshot.repository, [snapshot], 'terminal')).toContain(
      'Date         Stars',
    );
    expect(renderHistory(snapshot.repository, [snapshot], 'markdown')).toContain(
      '| Date | Stars | Forks |',
    );
    expect(JSON.parse(renderHistory(snapshot.repository, [snapshot], 'json'))).toMatchObject({
      repository: snapshot.repository,
    });
  });

  it('renders missing optional metadata and a completed milestone sequence', () => {
    const complete = makeSnapshot({ stars: 100_000, pushedAt: null, releasedAt: null });
    complete.description = null;
    complete.primaryLanguage = null;
    const completeReport = createFameReport(complete);
    expect(renderReport(completeReport, 'terminal')).toContain('No repository description.');
    expect(renderReport(completeReport, 'markdown')).toContain('_No repository description._');
    expect(renderReport(completeReport, 'markdown')).not.toContain('Next milestone');
  });
});
