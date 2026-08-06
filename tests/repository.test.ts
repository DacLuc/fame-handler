import { describe, expect, it } from 'vitest';

import {
  InvalidRepositoryError,
  parseRepositoryRef,
  repositoryKey,
  repositoryLabel,
} from '../src/index.js';

describe('repository parsing', () => {
  it.each([
    ['octo/hello-world', { owner: 'octo', repo: 'hello-world' }],
    ['https://github.com/octo/hello-world.git', { owner: 'octo', repo: 'hello-world' }],
    ['git@github.com:octo/hello-world.git', { owner: 'octo', repo: 'hello-world' }],
    ['ssh://git@github.example/octo/hello-world', { owner: 'octo', repo: 'hello-world' }],
  ])('parses %s', (input, expected) => {
    expect(parseRepositoryRef(input)).toEqual(expected);
  });

  it('rejects unsupported references', () => {
    expect(() => parseRepositoryRef('octo/hello/world')).toThrow(InvalidRepositoryError);
    expect(() => parseRepositoryRef('not valid')).toThrow('Invalid repository reference');
    expect(() => parseRepositoryRef('')).toThrow(InvalidRepositoryError);
    expect(() => parseRepositoryRef('https://')).toThrow(InvalidRepositoryError);
    expect(() => parseRepositoryRef('octo!/hello-world')).toThrow(InvalidRepositoryError);
  });

  it('normalizes keys but preserves labels', () => {
    const reference = parseRepositoryRef('Octo/Hello-World');
    expect(repositoryKey(reference)).toBe('octo/hello-world');
    expect(repositoryLabel(reference)).toBe('Octo/Hello-World');
  });
});
