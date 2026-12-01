# Release Checklist

This checklist applies to every release of `@oxog/cli`. It keeps the published tarball, public exports, and consumer type experience aligned.

## Release record

### 3.2.1 — 2026-12-01

- [x] Root package, website, and MCP server manifests are versioned `3.2.1`; root and website lockfile roots match.
- [x] `CHANGELOG.md` documents the 3.2.1 fixes.
- [x] `npm run check`, `npm run build` and `npm run test:package` pass.

### 3.2.0 — 2026-11-30

- [x] Root package, website, and MCP server manifests are versioned `3.2.0`; root and website lockfile roots match.
- [x] `CHANGELOG.md` documents the 3.2.0 fixes and the 2.x → 3.x migration notes (3.0.0 and 3.1.0 were never published).
- [x] `npm run prepublishOnly` (lint, typecheck incl. tests, coverage, build, packed-archive check) passes.

### 3.1.0 — 2026-08-17

- [x] Root package, website, and MCP server manifests are versioned `3.1.0`; root and website lockfile roots match.
- [x] `CHANGELOG.md` moves the quality-gate and dependency-security changes into the 3.1.0 release entry.
- [x] Root and website dependency audits are clean after the supported security updates.
- [x] The root `prepublishOnly` gate, website production build, tarball dry-run, and isolated consumer smoke test have passed for the release preparation changes.

## Prepare

- [ ] Review `CHANGELOG.md` and move the relevant **Unreleased** entries to the target version with its release date.
- [ ] Confirm `package.json` has the intended version and that `dependencies` remains empty with no `peerDependencies`.
- [ ] Confirm npm Trusted Publishing is configured for `@oxog/cli` (GitHub Actions · ersinkoc · CLI · publish.yml); the publish workflow uses OIDC, not an `NPM_TOKEN` secret.
- [ ] Confirm `README.md`, package exports, and changelog notes describe the same public API.

## Verify

Run these commands from the repository root:

```bash
npm run format:check
npm run typecheck
npm run lint
npm run prepublishOnly
npm pack --dry-run --json
```

`prepublishOnly` is the required release gate: it runs `npm run check` (lint, typecheck of sources and tests, coverage suite), builds ESM, CJS, and DTS outputs, and runs `npm run test:package`. The coverage thresholds in `vitest.config.ts` must remain at or above 95% for lines, functions, branches, and statements.

Inspect the `npm pack --dry-run --json` file list. It must contain only:

- `package.json`, `README.md`, and `LICENSE`;
- runtime bundles and declaration files under `dist/`.

It must not contain source files, tests, documentation, website assets, coverage output, or source maps.

## Consumer smoke test

`npm run test:package` (`scripts/check-package.mjs`, also part of `prepublishOnly` and CI) automates this: it installs the packed tarball into a temporary project, imports these public specifiers in both ESM and CommonJS, and runs the smoke tests in `tests/package/`:

- `@oxog/cli`
- `@oxog/cli/plugins`
- `@oxog/cli/config`
- `@oxog/cli/decorator`

It then runs a strict TypeScript consumer check with `module` and `moduleResolution` set to `NodeNext` (`skipLibCheck` off) and removes the temporary project.

## Publish

- [ ] Run the **Publish to npm** workflow (`workflow_dispatch`) with the version from `package.json`; it re-runs `prepublishOnly` and publishes the verified archive with provenance.
- [ ] Verify the published package from a clean consumer project and then tag/push the release commit according to the repository release policy.
