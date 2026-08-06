import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import envPaths from 'env-paths';

import { HistoryStoreError } from './errors.js';
import { repositoryKey } from './repository.js';
import type { HistoryStore, RepositoryRef, RepositorySnapshot } from './types.js';

const HISTORY_VERSION = 1;

interface HistoryDocument {
  version: number;
  snapshots: RepositorySnapshot[];
}

function isSnapshot(value: unknown): value is RepositorySnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const snapshot = value as Record<string, unknown>;
  const repository = snapshot.repository;
  const metrics = snapshot.metrics;
  return (
    typeof snapshot.capturedAt === 'string' &&
    typeof repository === 'object' &&
    repository !== null &&
    typeof (repository as Record<string, unknown>).owner === 'string' &&
    typeof (repository as Record<string, unknown>).repo === 'string' &&
    typeof metrics === 'object' &&
    metrics !== null &&
    typeof (metrics as Record<string, unknown>).stars === 'number' &&
    typeof (metrics as Record<string, unknown>).forks === 'number' &&
    typeof (metrics as Record<string, unknown>).openItems === 'number'
  );
}

function isHistoryDocument(value: unknown): value is HistoryDocument {
  if (typeof value !== 'object' || value === null) return false;
  const document = value as Record<string, unknown>;
  return (
    document.version === HISTORY_VERSION &&
    Array.isArray(document.snapshots) &&
    document.snapshots.every(isSnapshot)
  );
}

function sortByCapturedAt(snapshots: RepositorySnapshot[]): RepositorySnapshot[] {
  return snapshots.sort(
    (left, right) => Date.parse(left.capturedAt) - Date.parse(right.capturedAt),
  );
}

function snapshotDay(snapshot: RepositorySnapshot): string {
  const parsed = Date.parse(snapshot.capturedAt);
  if (Number.isNaN(parsed)) {
    throw new HistoryStoreError('Snapshot timestamps must be ISO-8601 dates.');
  }
  return new Date(parsed).toISOString().slice(0, 10);
}

/** JSON history store with one record per repository per UTC day. */
export class FileHistoryStore implements HistoryStore {
  readonly filePath: string;
  readonly maxEntriesPerRepository: number;

  constructor(filePath: string, maxEntriesPerRepository = 400) {
    if (!Number.isInteger(maxEntriesPerRepository) || maxEntriesPerRepository < 1) {
      throw new HistoryStoreError('maxEntriesPerRepository must be a positive integer.');
    }
    this.filePath = filePath;
    this.maxEntriesPerRepository = maxEntriesPerRepository;
  }

  async read(repository: RepositoryRef): Promise<RepositorySnapshot[]> {
    const document = await this.readDocument();
    const key = repositoryKey(repository);
    return sortByCapturedAt(
      document.snapshots.filter((snapshot) => repositoryKey(snapshot.repository) === key),
    );
  }

  async append(snapshot: RepositorySnapshot): Promise<void> {
    const document = await this.readDocument();
    const key = repositoryKey(snapshot.repository);
    const day = snapshotDay(snapshot);
    const unrelated = document.snapshots.filter((entry) => repositoryKey(entry.repository) !== key);
    const sameRepository = document.snapshots.filter(
      (entry) => repositoryKey(entry.repository) === key && snapshotDay(entry) !== day,
    );
    const retained = sortByCapturedAt([...sameRepository, snapshot])
      .slice(-this.maxEntriesPerRepository)
      .map((entry) => entry);

    await this.writeDocument({
      version: HISTORY_VERSION,
      snapshots: sortByCapturedAt([...unrelated, ...retained]),
    });
  }

  private async readDocument(): Promise<HistoryDocument> {
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const document: unknown = JSON.parse(raw);
      if (!isHistoryDocument(document)) {
        throw new HistoryStoreError(`History file ${this.filePath} has an unsupported format.`);
      }
      return document;
    } catch (error) {
      if (isMissingFile(error)) return { version: HISTORY_VERSION, snapshots: [] };
      if (error instanceof HistoryStoreError) throw error;
      throw new HistoryStoreError(`Unable to read history file ${this.filePath}.`, error);
    }
  }

  private async writeDocument(document: HistoryDocument): Promise<void> {
    const temporaryPath = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await mkdir(dirname(this.filePath), { recursive: true });
      await writeFile(temporaryPath, `${JSON.stringify(document, null, 2)}\n`, {
        encoding: 'utf8',
        mode: 0o600,
      });
      await rename(temporaryPath, this.filePath);
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw new HistoryStoreError(`Unable to write history file ${this.filePath}.`, error);
    }
  }
}

function isMissingFile(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ENOENT'
  );
}

/** The default persistent store used by the CLI; the SDK never creates it automatically. */
export function createDefaultHistoryStore(): FileHistoryStore {
  const paths = envPaths('fame-handler');
  return new FileHistoryStore(join(paths.data, 'history.json'));
}
