import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { releaseProblems } from '../scripts/check-release.mjs';

const script = join(import.meta.dirname, '..', 'scripts', 'check-release.mjs');
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) {
    rmSync(d, { recursive: true, force: true });
  }
});

// The developer's own git configuration and any GIT_* variables (set when run from a hook) are kept out, so
// signing, hooks or templates cannot fail these tests, and no call can land in the real repository.
const gitEnv = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};
const git = (dir: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: gitEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

const CHANGELOG = '# Changelog\n\n## [Unreleased]\n\n## [0.2.0] - 2026-12-08\n\n- Something.\n';

/**
 * A repository in order for releasing 0.2.0: on a clean `main`, pushed to a bare `origin`, with an annotated
 * `v0.2.0` on HEAD there too, and a changelog section. Each test then breaks one thing.
 */
function release(opts: { changelog?: string; lightweight?: boolean } = {}): { repo: string; origin: string } {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'shotdoc-release-')));
  dirs.push(base);
  const origin = join(base, 'origin.git');
  const repo = join(base, 'repo');
  git(base, 'init', '-q', '--bare', '-b', 'main', origin);
  git(base, 'init', '-q', '-b', 'main', repo);
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'x', version: '0.2.0' }));
  writeFileSync(join(repo, 'CHANGELOG.md'), opts.changelog ?? CHANGELOG);
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', '0.2.0');
  if (opts.lightweight) {
    git(repo, 'tag', 'v0.2.0');
  } else {
    git(repo, 'tag', '-a', 'v0.2.0', '-m', '0.2.0');
  }
  git(repo, 'remote', 'add', 'origin', origin);
  git(repo, 'push', '-q', 'origin', 'main', 'v0.2.0');
  return { repo, origin };
}
const commit = (repo: string, file = 'more.txt') => {
  writeFileSync(join(repo, file), 'more\n');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'more');
};

// The check itself runs git with this process's environment, so the same variables are taken out of it for
// the length of this file: under a git hook, GIT_DIR would point the check at the real checkout. The
// developer's configuration is switched off the same way, since it could refuse the file-based origin.
const inherited: Record<string, string | undefined> = {};
beforeAll(() => {
  for (const k of Object.keys(process.env).filter((k) => k.startsWith('GIT_'))) {
    inherited[k] = process.env[k];
    delete process.env[k];
  }
  process.env.GIT_CONFIG_GLOBAL = gitEnv.GIT_CONFIG_GLOBAL;
  process.env.GIT_CONFIG_NOSYSTEM = gitEnv.GIT_CONFIG_NOSYSTEM;
});
afterAll(() => {
  delete process.env.GIT_CONFIG_GLOBAL;
  delete process.env.GIT_CONFIG_NOSYSTEM;
  Object.assign(process.env, inherited);
});

describe('the release check', () => {
  test('passes a clean, pushed, tagged main with a changelog section', () => {
    expect(releaseProblems(release().repo)).toEqual([]);
  });

  test('passes with a lightweight tag', () => {
    expect(releaseProblems(release({ lightweight: true }).repo)).toEqual([]);
  });

  test('another branch is named, with what to do', () => {
    const { repo } = release();
    git(repo, 'switch', '-q', '-c', 'feat/thing');
    const problems = releaseProblems(repo);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(
      /the current branch is `feat\/thing`, not `main`\.\n {4}Publish from main: git switch main/,
    );
  });

  test('a detached HEAD is refused', () => {
    const { repo } = release();
    git(repo, 'switch', '-q', '--detach');
    expect(releaseProblems(repo)).toEqual([expect.stringContaining('no branch is checked out')]);
  });

  test.each([
    ['an untracked file', (repo: string) => writeFileSync(join(repo, 'new.txt'), 'x')],
    ['a modified file', (repo: string) => writeFileSync(join(repo, 'package.json'), '{"name":"x","version":"0.2.0" }')],
    [
      'a staged file',
      (repo: string) => {
        writeFileSync(join(repo, 'new.txt'), 'x');
        git(repo, 'add', 'new.txt');
      },
    ],
  ])('%s makes the working tree not clean', (_name, dirty) => {
    const { repo } = release();
    dirty(repo);
    expect(releaseProblems(repo)).toEqual([
      expect.stringContaining('the working tree is not clean: 1 modified, staged or untracked file.'),
    ]);
  });

  test('an untracked file is found even when the git configuration hides untracked files', () => {
    const { repo } = release();
    git(repo, 'config', 'status.showUntrackedFiles', 'no');
    writeFileSync(join(repo, 'new.txt'), 'x');
    expect(releaseProblems(repo)).toEqual([expect.stringContaining('the working tree is not clean')]);
  });

  test('a commit that is not on origin: main differs, and the tag is on another commit', () => {
    const { repo } = release();
    commit(repo);
    const problems = releaseProblems(repo);
    expect(problems).toEqual([
      expect.stringContaining('the tag `v0.2.0` is not on the commit being published'),
      expect.stringContaining('`main` here and on `origin` differ'),
    ]);
    expect(problems[1]).toContain('git push origin main --follow-tags');
  });

  test('origin ahead of here is also a difference', () => {
    const { repo } = release();
    commit(repo);
    git(repo, 'push', '-q', 'origin', 'main');
    git(repo, 'reset', '-q', '--hard', 'HEAD~1');
    const problems = releaseProblems(repo);
    expect(problems).toEqual([expect.stringContaining('`main` here and on `origin` differ')]);
    // Pushing would be rejected: the advice is to pull.
    expect(problems[0]).toContain('git pull');
    expect(problems[0]).not.toContain('git push');
  });

  test('on another branch with its own commit, main is not said to differ', () => {
    const { repo } = release();
    git(repo, 'switch', '-q', '-c', 'feat/thing');
    commit(repo);
    expect(releaseProblems(repo)).toEqual([
      expect.stringContaining('the current branch is `feat/thing`'),
      expect.stringContaining('the tag `v0.2.0` is not on the commit being published'),
    ]);
  });

  test('no tag for the version names the tag', () => {
    const { repo } = release();
    git(repo, 'tag', '-d', 'v0.2.0');
    const problems = releaseProblems(repo);
    expect(problems).toEqual([expect.stringContaining('there is no tag `v0.2.0` for the version in package.json.')]);
    // origin still has it, so the advice is to fetch, not to create another.
    expect(problems[0]).toContain('git fetch origin tag v0.2.0');
  });

  test('a tag that exists nowhere is to be created as an annotated tag, which --follow-tags pushes', () => {
    const { repo, origin } = release();
    git(repo, 'tag', '-d', 'v0.2.0');
    git(origin, 'tag', '-d', 'v0.2.0');
    expect(releaseProblems(repo)).toEqual([expect.stringContaining('git tag -a v0.2.0 -m v0.2.0')]);
  });

  test('a tag that was not pushed says to push it', () => {
    const { repo, origin } = release();
    git(origin, 'tag', '-d', 'v0.2.0');
    const problems = releaseProblems(repo);
    expect(problems).toEqual([expect.stringContaining('the tag `v0.2.0` is not on `origin`.')]);
    expect(problems[0]).toContain('git push origin v0.2.0');
  });

  test('a tag on origin that points elsewhere is reported', () => {
    const { repo } = release();
    // Move main and the local tag on; origin gets main but keeps the old tag.
    commit(repo);
    git(repo, 'tag', '-f', '-a', 'v0.2.0', '-m', 'again');
    git(repo, 'push', '-q', 'origin', 'main');
    const problems = releaseProblems(repo);
    expect(problems).toEqual([expect.stringContaining('the tag `v0.2.0` on `origin` points at another commit.')]);
    // Pushing the tag would be rejected, so that is not the advice.
    expect(problems[0]).not.toContain('git push');
  });

  test.each([
    ['still under Unreleased', '# Changelog\n\n## [Unreleased]\n\n- Something.\n\n## [0.1.2] - 2026-11-29\n'],
    ['a heading with no date', '# Changelog\n\n## [0.2.0]\n'],
    ['a longer version that only starts the same', '# Changelog\n\n## [0.2.01] - 2026-12-08\n'],
  ])('changelog: %s is not a section for the version', (_name, changelog) => {
    const problems = releaseProblems(release({ changelog }).repo);
    expect(problems).toEqual([expect.stringContaining('CHANGELOG.md has no section for 0.2.0')]);
    expect(problems[0]).toContain('`## [0.2.0] - <date>`');
  });

  test('every problem is listed in one run', () => {
    const { repo } = release();
    git(repo, 'tag', '-d', 'v0.2.0');
    git(repo, 'switch', '-q', '-c', 'other');
    writeFileSync(join(repo, 'new.txt'), 'x');
    expect(releaseProblems(repo)).toEqual([
      expect.stringContaining('the current branch is `other`'),
      expect.stringContaining('the working tree is not clean'),
      expect.stringContaining('there is no tag `v0.2.0`'),
    ]);
  });

  test('an origin that cannot be reached is one problem, not several', () => {
    const { repo } = release();
    git(repo, 'remote', 'set-url', 'origin', join(repo, '..', 'nowhere.git'));
    const problems = releaseProblems(repo);
    expect(problems).toEqual([expect.stringContaining('could not read `origin`')]);
    expect(problems[0]).toMatch(/GitHub: .*nowhere\.git/); // git's own complaint is passed on
  });

  test('a git status that fails is a problem, not a clean tree', () => {
    const { repo } = release();
    writeFileSync(join(repo, '.git', 'index'), 'not an index');
    expect(releaseProblems(repo)).toEqual([
      expect.stringContaining('could not tell whether the working tree is clean: '),
    ]);
  });

  test('a directory that is not a repository is one problem', () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), 'shotdoc-release-')));
    dirs.push(dir);
    mkdirSync(join(dir, 'sub'));
    writeFileSync(join(dir, 'package.json'), '{"name":"x","version":"0.2.0"}');
    expect(releaseProblems(dir)).toEqual([expect.stringContaining('could not read the commit to publish')]);
  });

  test('a package.json with no version is one problem, not a crash', () => {
    const { repo } = release();
    writeFileSync(join(repo, 'package.json'), '{"name":"x"}');
    expect(releaseProblems(repo)).toEqual([expect.stringContaining('package.json has no version')]);
  });
});

describe('the release check as `prepublishOnly` runs it', () => {
  // The suite itself runs under `npm publish`, which may be a dry run: each case sets the variable itself.
  const run = (repo: string, dryRun: boolean, path = script) => {
    const { npm_config_dry_run: _inherited, ...env } = process.env;
    const r = spawnSync(process.execPath, [path], {
      cwd: repo,
      encoding: 'utf8',
      env: dryRun ? { ...env, npm_config_dry_run: 'true' } : env,
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const broken = () => {
    const { repo } = release();
    git(repo, 'tag', '-d', 'v0.2.0');
    return repo;
  };

  test('in order: silent, status 0', () => {
    expect(run(release().repo, false)).toEqual({ code: 0, out: '', err: '' });
  });

  test('a problem stops a publish: status 1 and the list', () => {
    const r = run(broken(), false);
    expect(r.code).toBe(1);
    expect(r.err).toContain('Release check: not publishing.');
    expect(r.err).toContain('  - there is no tag `v0.2.0`');
  });

  test('a dry run prints the same problems as warnings and goes on', () => {
    const r = run(broken(), true);
    expect(r.code).toBe(0);
    expect(r.err).toContain('a real publish would stop for:');
    expect(r.err).toContain('  - there is no tag `v0.2.0`');
  });

  test('reached through a symlink, the check still runs', () => {
    const repo = broken();
    const link = join(repo, '..', 'linked-scripts');
    symlinkSync(join(script, '..'), link);
    const r = run(repo, false, join(link, 'check-release.mjs'));
    expect(r.code).toBe(1);
    expect(r.err).toContain('there is no tag `v0.2.0`');
  });

  test('a dry run with nothing wrong prints nothing', () => {
    expect(run(release().repo, true)).toEqual({ code: 0, out: '', err: '' });
  });
});
