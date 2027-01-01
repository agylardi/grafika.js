# Releasing

The fixed procedure for every release, from a small fix to a major version. Steps are never skipped; a step that does not apply gets a reason in the release notes.

## Which number?

| Change | Version | Example |
|---|---|---|
| Fixes only, same API and same pictures | patch | 1.0.0 → 1.0.1 |
| New features; old sketches keep their pictures | minor | 1.0.1 → 1.1.0 |
| An API is removed, or old sketches look different | major | 1.4.0 → 2.0.0 |
| Not yet tried on real devices | pre-release | 1.1.0-rc.1 |

Minor and major versions start with at least one release candidate. A security fix is always released on its own, as a patch, without new features.

## 1. Evaluate the current version

Before writing anything new:

- [ ] Reproduce the open bug reports, and fix fatal bugs first.
- [ ] Look for features that are incomplete in 2D, in 3D, or on one of the two backends.
- [ ] Do the security review below for the current code. Fix what you find before adding features.

## 2. Build and test

- [ ] Every fix has a test that fails without it.
- [ ] Every new feature follows the rules in [CONTRIBUTING.md](CONTRIBUTING.md).
- [ ] The version is the same in `grafika.js` (twice) and `package.json`, and `CHANGELOG.md` has a section for it with the date and the AI model that wrote it.
- [ ] All automatic checks pass:

```bash
npm run release:check
```

This checks versions, changelog, and types, looks for secrets, then runs unit tests, documentation examples, the demo page, the npm package, `npm audit`, fuzzing with more rounds than in CI, and the pixel tests on both backends. It needs Playwright and takes several minutes. Nothing counts as passed when it was skipped.

## 3. Security review

Read the changes since the last tag (`git diff <last tag>`) and answer every question. "No change in this area" is an answer.

- [ ] **New input.** Does it read a new file format, URL, or string? Are sizes limited before memory is allocated? Is it in `test/fuzz.mjs`?
- [ ] **Loops and regular expressions.** Can a sketch or file make one run for seconds? Are counts limited with `W_LIMIT`?
- [ ] **Isolation.** Can a sketch in `check` reach the file system, environment, network, or a Node object through something new? Can it forge a report?
- [ ] **Browser commands.** Does the local server still serve only known file types, without hidden files? Is the network still blocked?
- [ ] **Output.** Is text escaped in SVG and HTML? Are new elements or attributes on the allow list?
- [ ] **Shaders.** Can user code get out of its function, or make the translator grow without limit?
- [ ] **Objects.** Are names from outside looked up with `Map` or `hasOwnProperty`, so that `__proto__` is harmless?
- [ ] **Dependencies and workflows.** Are there still no runtime dependencies? Do workflows still have the smallest permissions?
- [ ] **Attack it.** Write at least one hostile sketch or file for each new area. Keep the ones that worked as tests.

Write the result in the changelog under **Security**: what was reviewed, what was found, and what was fixed. If a published version is vulnerable, say so plainly and publish a GitHub security advisory.

## 4. Try it on real devices

For release candidates and final minor or major versions:

- [ ] Open `demo.html` and look at every demo.
- [ ] Run `benchmark.html` in Chrome on a computer and on a phone, and in Firefox and Safari when available. Every picture check must be correct.
- [ ] Compare the speed with the last release. Explain anything more than 20% slower after measuring twice.

Browsers that were not tried are listed in the README as not verified.

## 5. Publish

```bash
git add -A
git commit -m "grafika.js X.Y.Z"
git push origin main
```

Wait until CI is green for that commit. Then:

```bash
git tag -a vX.Y.Z -m "grafika.js X.Y.Z"
git push origin vX.Y.Z
```

The tag starts the **Release** workflow: it checks that tag, version, and changelog agree, runs the tests again, and creates the GitHub release with the changelog text and the built files. To publish on npm, from a clean checkout of the tag:

```bash
npm publish                 # a release candidate: npm publish --tag next
```

## 6. Afterwards

- [ ] Open the demo page on GitHub Pages, and install the npm package in an empty folder.
- [ ] Something broken? Do not move or reuse a tag. Fix it and release the next patch. If a version is harmful, also run `npm deprecate grafika.js@X.Y.Z "reason"`.
