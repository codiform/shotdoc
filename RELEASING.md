# Releasing

shotdoc is published to npm as `shotdoc`. It stays below 1.0.0 until the project calls it stable, and the README says so.

## The release check

`npm publish` first runs `scripts/check-release.mjs`, which refuses to publish unless all of these hold:

- the current branch is `main`;
- the working tree is clean: nothing modified, staged or untracked;
- `HEAD` is the commit `main` points at on GitHub;
- the tag `v<version>`, for the version in `package.json`, is on `HEAD`, here and on GitHub;
- `CHANGELOG.md` has a section `## [<version>] - <date>`.

It lists everything that is wrong in one run, each with what to do. There is no way to skip it. So the version commit and its tag are pushed **before** publishing; the steps below are in that order.

## Releasing

Publishing needs an npm account that can publish `shotdoc`, with two-factor authentication.

1. Be on `main`, up to date, with a clean working tree.
2. Run the checks:

   ```sh
   npm run format
   npm run lint
   npm run typecheck
   npm test
   npm run smoke:package
   ```

3. Update `CHANGELOG.md`: rename the `Unreleased` section to the new version and today's date, add an empty `Unreleased` above it, and update the links at the bottom. Commit this before setting the version.
4. Set the version. `npm version patch` (or `minor`) updates `package.json` and creates a `vX.Y.Z` commit and tag, both only on your machine until you push them.
5. Optionally, look at what would be published:

   ```sh
   npm publish --dry-run
   ```

   It should name the version you expect and list only `dist/`, `README.md`, `package.json` and `LICENSE`. A dry run prints the release check's findings as warnings and goes on, so at this point it warns that the commit and tag are not on GitHub yet.
6. Push the version commit and its tag:

   ```sh
   git push origin main --follow-tags
   ```

7. Publish:

   ```sh
   npm publish
   ```

   npm asks for a one-time password. It runs `prepublishOnly` first: the release check, then the tests, so a problem stops the publish before anything is uploaded. Then `prepack` compiles, so the package is never stale.

   If the publish fails after the tag is pushed, the tag is still right. When the failure was not in the code (a wrong one-time password, the network), publish the same commit again. When it was, fix it and release the next patch version; do not move the tag.
8. Create a GitHub release for the tag, with that version's section of `CHANGELOG.md` as its notes.
9. Check the package page on npmjs.com, including that the README's links work.

## A bad release

A published version cannot be republished or edited. Publish a fixed version, then mark the bad one:

```sh
npm deprecate shotdoc@0.1.0 "Broken: use 0.1.1"
```

## Publishing from CI

Trusted publishing lets a GitHub Actions workflow publish without a stored token. It is configured on npmjs.com for a package that already exists, so the first release is manual. Follow npm's documentation on trusted publishing for the current steps, as they change; this file deliberately does not repeat them. Adding a release workflow is a separate change.
