import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { FileHistoryStore, HistoryStoreError } from '../src/index.js';
import { makeSnapshot } from './fixtures.js';

const temporaryDirectories: string[] = [];

async function temporaryFile(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'fame-handler-test-'));
  temporaryDirectories.push(directory);
  return join(directory, 'history.json');
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) =>
        import('node:fs/promises').then(({ rm }) =>
          rm(directory, { recursive: true, force: true }),
        ),
      ),
  );
});

describe('FileHistoryStore', () => {
  it('stores one snapshot per UTC day and preserves chronological reads', async () => {
    const filePath = await temporaryFile();
    const store = new FileHistoryStore(filePath);
    const first = makeSnapshot({ capturedAt: '2026-01-01T01:00:00.000Z', stars: 1 });
    const replacement = makeSnapshot({ capturedAt: '2026-01-01T20:00:00.000Z', stars: 2 });
    const second = makeSnapshot({ capturedAt: '2026-01-02T01:00:00.000Z', stars: 3 });

    await store.append(first);
    await store.append(replacement);
    await store.append(second);

    expect((await store.read(first.repository)).map((snapshot) => snapshot.metrics.stars)).toEqual([
      2, 3,
    ]);
    expect(JSON.parse(await readFile(filePath, 'utf8'))).toMatchObject({ version: 1 });
  });

  it('returns an empty collection before a history file exists', async () => {
    const store = new FileHistoryStore(await temporaryFile());
    await expect(store.read({ owner: 'octo', repo: 'hello-world' })).resolves.toEqual([]);
  });

  it('retains the newest configured number of records per repository', async () => {
    const store = new FileHistoryStore(await temporaryFile(), 2);
    await store.append(makeSnapshot({ capturedAt: '2026-01-01T00:00:00.000Z', stars: 1 }));
    await store.append(makeSnapshot({ capturedAt: '2026-01-02T00:00:00.000Z', stars: 2 }));
    await store.append(makeSnapshot({ capturedAt: '2026-01-03T00:00:00.000Z', stars: 3 }));
    expect(
      (await store.read({ owner: 'octo', repo: 'hello-world' })).map(
        (entry) => entry.metrics.stars,
      ),
    ).toEqual([2, 3]);
  });

  it('keeps histories for other repositories', async () => {
    const store = new FileHistoryStore(await temporaryFile());
    await store.append(makeSnapshot({ repository: { owner: 'octo', repo: 'one' } }));
    await store.append(makeSnapshot({ repository: { owner: 'octo', repo: 'two' } }));
    expect(await store.read({ owner: 'octo', repo: 'one' })).toHaveLength(1);
    expect(await store.read({ owner: 'octo', repo: 'two' })).toHaveLength(1);
  });

  it('rejects invalid store configuration and malformed history files', async () => {
    expect(() => new FileHistoryStore('history.json', 0)).toThrow(HistoryStoreError);
    const filePath = await temporaryFile();
    await writeFile(filePath, '{"version":1,"snapshots":[{}]}', 'utf8');
    await expect(
      new FileHistoryStore(filePath).read({ owner: 'octo', repo: 'hello-world' }),
    ).rejects.toThrow('unsupported format');
  });

  it('reports write errors without leaving usable partial history', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'fame-handler-test-file-'));
    temporaryDirectories.push(directory);
    const blocker = join(directory, 'blocker');
    await writeFile(blocker, 'not a directory', 'utf8');
    const store = new FileHistoryStore(join(blocker, 'history.json'));
    await expect(store.append(makeSnapshot())).rejects.toThrow(HistoryStoreError);
  });

  it('rejects an invalid snapshot timestamp before writing', async () => {
    const store = new FileHistoryStore(await temporaryFile());
    await expect(store.append(makeSnapshot({ capturedAt: 'unknown' }))).rejects.toThrow('ISO-8601');
  });
});
