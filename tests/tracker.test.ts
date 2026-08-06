import { describe, expect, it, vi } from 'vitest';

import { createFameTracker, InvalidRepositoryError } from '../src/index.js';
import type { HistoryStore, RepositoryDataSource } from '../src/types.js';
import { makeSnapshot } from './fixtures.js';

describe('FameTracker', () => {
  it('uses an injected source and remains side-effect free for report calls', async () => {
    const snapshot = makeSnapshot();
    const source: RepositoryDataSource = { getSnapshot: vi.fn(async () => snapshot) };
    const tracker = createFameTracker({ dataSource: source });
    const report = await tracker.report('octo/hello-world', {
      now: new Date('2026-02-01T00:00:00.000Z'),
    });
    expect(source.getSnapshot).toHaveBeenCalledWith({ owner: 'octo', repo: 'hello-world' });
    expect(report.snapshot).toBe(snapshot);
  });

  it('reads then appends only when explicitly tracking history', async () => {
    const previous = makeSnapshot({ capturedAt: '2026-01-01T00:00:00.000Z', stars: 4 });
    const current = makeSnapshot({ capturedAt: '2026-02-01T00:00:00.000Z', stars: 5 });
    const source: RepositoryDataSource = { getSnapshot: vi.fn(async () => current) };
    const store: HistoryStore = {
      read: vi.fn(async () => [previous]),
      append: vi.fn(async () => undefined),
    };
    const report = await createFameTracker({ dataSource: source }).track(current.repository, store);
    expect(report.milestones.find((milestone) => milestone.threshold === 5)?.isNew).toBe(true);
    expect(store.read).toHaveBeenCalledBefore(store.append as ReturnType<typeof vi.fn>);
    expect(store.append).toHaveBeenCalledWith(current);
  });

  it('validates object references before accessing the source', async () => {
    const source: RepositoryDataSource = { getSnapshot: vi.fn() };
    await expect(
      createFameTracker({ dataSource: source }).getSnapshot({ owner: '', repo: 'x' }),
    ).rejects.toThrow(InvalidRepositoryError);
    expect(source.getSnapshot).not.toHaveBeenCalled();
  });
});
