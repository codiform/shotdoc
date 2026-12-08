// Release check, run by `prepublishOnly` before the tests: refuses `npm publish` unless the release is on a
// clean `main` that is on GitHub, tagged `v<version>` there, and described in CHANGELOG.md. npm cannot undo
// a publish, so this stops the mistakes it would make permanent. `npm publish --dry-run` gets the same
// findings as warnings. There is deliberately no way to skip it.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

function git(dir, args) {
  // No prompt and a time limit: a credential or passphrase prompt must not hang `npm publish`.
  const r = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  const said = (r.stderr ?? '').trim() || r.error?.message || '';
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), said: said.split('\n')[0] ?? '' };
}

/** The commits `main` and the tag point at on `origin`, or git's complaint when the remote cannot be read. */
function remoteRefs(dir, tag) {
  const r = git(dir, ['ls-remote', '--heads', '--tags', 'origin']);
  if (!r.ok) {
    return { failed: r.said || 'git ls-remote failed' };
  }
  const refs = new Map(r.out.split('\n').flatMap((line) => (line ? [line.split('\t').reverse()] : [])));
  // An annotated tag is listed twice: the tag itself, and `^{}` for the commit it points at.
  return { main: refs.get('refs/heads/main'), tag: refs.get(`refs/tags/${tag}^{}`) ?? refs.get(`refs/tags/${tag}`) };
}

/**
 * Everything that would make publishing the repository at `dir` a mistake: one entry per problem, each with
 * the action that corrects it. Empty when the release is in order.
 */
export function releaseProblems(dir) {
  const problems = [];
  const add = (what, fix) => problems.push(`${what}\n    ${fix}`);
  let version;
  try {
    version = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version;
  } catch {
    // Reported below: no version could be read.
  }
  if (typeof version !== 'string' || !version) {
    add('package.json has no version to check the release against.', 'Run this from the package directory.');
    return problems;
  }
  const tag = `v${version}`;

  // A git command that fails proves nothing: each failure is a finding, never a pass.
  const head = git(dir, ['rev-parse', '--verify', '-q', 'HEAD^{commit}']);
  if (!head.ok) {
    add(
      `could not read the commit to publish: ${head.said || 'not a git repository, or one with no commits'}`,
      'Run this in the shotdoc checkout.',
    );
    return problems;
  }

  const branch = git(dir, ['symbolic-ref', '--short', '-q', 'HEAD']).out;
  if (branch !== 'main') {
    add(
      branch ? `the current branch is \`${branch}\`, not \`main\`.` : 'no branch is checked out (detached HEAD).',
      'Publish from main: git switch main',
    );
  }

  // Untracked files are asked for by name: the user's git configuration may hide them.
  const status = git(dir, ['status', '--porcelain', '--untracked-files=normal']);
  if (!status.ok) {
    add(
      `could not tell whether the working tree is clean: ${status.said || 'git status failed'}`,
      'Repair the repository (see: git status), then try again.',
    );
  } else if (status.out) {
    const count = status.out.split('\n').length;
    add(
      `the working tree is not clean: ${count} modified, staged or untracked ${count === 1 ? 'file' : 'files'}.`,
      'Commit or remove them (see: git status).',
    );
  }

  const remote = remoteRefs(dir, tag);
  const localTag = git(dir, ['rev-parse', '-q', '--verify', `refs/tags/${tag}^{commit}`]);
  const tagIsHere = localTag.ok && localTag.out === head.out;
  if (!localTag.ok) {
    add(
      `there is no tag \`${tag}\` for the version in package.json.`,
      remote.tag
        ? `It is on \`origin\`: fetch it with: git fetch origin tag ${tag}`
        : `Create it with \`npm version\`, or: git tag -a ${tag} -m ${tag}`,
    );
  } else if (!tagIsHere) {
    add(
      `the tag \`${tag}\` is not on the commit being published (it is on ${localTag.out.slice(0, 7)}, HEAD is ${head.out.slice(0, 7)}).`,
      'Publish the tagged commit, or set a new version with `npm version`.',
    );
  }

  if (remote.failed) {
    add(
      `could not read \`origin\` to check that the commit and its tag are on GitHub: ${remote.failed}`,
      'Check the network, your access and the remote (see: git remote -v), then try again.',
    );
  } else {
    // On another branch the first finding already says to switch; comparing that branch with main adds nothing.
    if (branch === 'main' && remote.main !== head.out) {
      const ahead = remote.main && git(dir, ['merge-base', '--is-ancestor', remote.main, 'HEAD']).ok;
      add(
        '`main` here and on `origin` differ: HEAD is not the commit `main` points at on GitHub.',
        ahead || !remote.main
          ? 'Push it: git push origin main --follow-tags'
          : '`origin` has commits this `main` does not: git pull, then release from the result.',
      );
    }
    // Only worth saying when the local tag is right: otherwise the finding above already covers it.
    if (tagIsHere && remote.tag !== head.out) {
      if (remote.tag) {
        add(
          `the tag \`${tag}\` on \`origin\` points at another commit.`,
          'A pushed tag should not be moved: set a new version with `npm version` and release that.',
        );
      } else {
        add(`the tag \`${tag}\` is not on \`origin\`.`, `Push the tag: git push origin ${tag}`);
      }
    }
  }

  const heading = `## [${version}] - <date>`;
  const changelog = join(dir, 'CHANGELOG.md');
  const dated = new RegExp(
    `^## \\[${version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\] - \\d{4}-\\d{2}-\\d{2}\\s*$`,
    'm',
  );
  if (!existsSync(changelog) || !dated.test(readFileSync(changelog, 'utf8'))) {
    add(
      `CHANGELOG.md has no section for ${version} (looked for a heading like \`${heading}\`).`,
      'Rename the Unreleased section to the version and date, and commit that before setting the version.',
    );
  }
  return problems;
}

// Both sides are real paths: a checkout reached through a symlink must not make this false, because then
// nothing would be checked and the publish would go on.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const problems = releaseProblems(process.cwd());
  if (problems.length > 0) {
    const dryRun = process.env.npm_config_dry_run === 'true';
    const list = problems.map((p) => `  - ${p}`).join('\n');
    console.error(
      dryRun
        ? `Release check: this is a dry run, so it goes on, but a real publish would stop for:\n${list}\n`
        : `Release check: not publishing.\n${list}\n`,
    );
    process.exit(dryRun ? 0 : 1);
  }
}
