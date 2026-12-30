/** The release notes (Stage 107): Git agrees with every number on the page. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync('client/releases/index.html', 'utf8');
const releases = [...page.matchAll(/<article class="release" data-version="(\d+)" data-commit="(\w+)">([\s\S]*?)<\/article>/g)].map(
  ([, version, commit, words]) => ({ version: version!, commit: commit!, words: words! }),
);
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();

describe('the release notes', () => {
  it('has every release in the shape this test reads, newest first', () => {
    expect(releases.length).toBeGreaterThanOrEqual(3);
    expect(releases).toHaveLength(page.split('<article').length - 2); // one more is in the how-to comment
    const versions = releases.map((release) => Number(release.version));
    expect(versions).toEqual([...new Set(versions)].sort((a, b) => b - a));
  });

  it.each(releases)('version $version is commit $commit', ({ version, commit, words }) => {
    expect(git('rev-list', '--count', commit)).toBe(version);
    expect(words).toContain(`<h2>Version ${version}</h2>`);
    expect(words).toContain(`Git commit ${commit}`);
    expect(words).toContain(`datetime="${git('show', '-s', '--format=%ad', '--date=short', commit)}"`);
  });
});
