# storyboard-os: how it works

Mapped at 2026-12-29 from commit 18a53f1 by Atlas 1.28.0.

## What this is

20 parts, mostly TypeScript (332 files), Astro (34), JavaScript (13), CSS (2) and shell (1). Work enters through 7 doors; CI and Publish to npm each reach 17 parts, and CI is followed because a pull request goes through it. It deploys a site to GitHub Pages. People run storyboard-os and storyboard-os-mcp.

## What changed since 2026-12-29 (f5c66ad)

- CI now also runs packages/storyboard-app-shell/src/canvasIntegration.dom.test.tsx, packages/storyboard-canvas/src/viewSync.test.ts, packages/storyboard-storage/src/storage.perf.test.ts and 1 more.
- Publish to npm now also runs packages/storyboard-app-shell/src/canvasIntegration.dom.test.tsx, packages/storyboard-canvas/src/viewSync.test.ts, packages/storyboard-storage/src/storage.perf.test.ts and 1 more.
- docs/schemas/project-campaign-handoff.schema.json is now read by packages/marketing-storyboard-domain/src/handoff.test.ts.
- docs/schemas/storyboard-patch.schema.json is now also read by packages/storyboard-core/src/patchProposal.test.ts.
- packages/marketing-storyboard-domain/schema/project-campaign-handoff.schema.json is now read by packages/marketing-storyboard-domain/src/handoff.test.ts.
- And 2 more new writers and readers of places.
- 21 files added, 1 removed and 73 changed content, across 19 parts.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 16 paths; or by hand. Runs .github/scripts/check-docs-commands.mjs, .github/scripts/check-pack-contents.mjs, .github/scripts/check-site-dist.mjs and 187 more; builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 8 more.
2. **Publish to npm.** When a tag matching `v*` is pushed; when a release is published; or by hand. Runs .github/scripts/check-docs-commands.mjs, .github/scripts/check-pack-contents.mjs, .github/scripts/check-spdx.mjs and 180 more; builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 10 more; checks packages/storyboard-mcp/server.json, site/astro.config.mjs and site/src/.
3. **Deploy site to GitHub Pages.** On a push to main touching 6 paths; or by hand. Runs .github/scripts/check-site-dist.mjs, site/scripts/verify-site.mjs, site/astro.config.mjs and 2 more.
4. **CodeQL.** On a pull request to main; on a schedule (`23 4 * * 1`), Monday at 04:23 UTC; or by hand. Runs no file this map can see.
5. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`7 8 * * 6`), Saturday at 08:07 UTC; or by hand. Runs no file this map can see.
6. **storyboard-os-mcp** (a command people run). Runs packages/storyboard-mcp/src/cli.ts.
7. **storyboard-os** (a command people run). Runs packages/storyboard-sidecar/src/cli.ts.

## What happens through CI

1. The workflow runs 7 files in .github, site/scripts/verify-site.mjs, site/astro.config.mjs and site/src/ in site, packages/storyboard-mcp/src/cli.ts, packages/storyboard-mcp/src/saltglassC4.test.ts and packages/storyboard-mcp/src/server.test.ts in storyboard-mcp, 4 files in storyboard-sidecar, apps/cinematic-storyboard/astro.config.mjs and apps/cinematic-storyboard/src/ in cinematic-storyboard, and 154 files in 12 more parts; it builds packages/cinematic-storyboard-domain/src/index.ts in cinematic-storyboard-domain, packages/marketing-storyboard-domain/src/index.ts in marketing-storyboard-domain, packages/rpg-storyboard-domain/src/index.ts in rpg-storyboard-domain, packages/screenplay-storyboard-domain/src/index.ts in screenplay-storyboard-domain, packages/storyboard-app-shell/src/index.ts in storyboard-app-shell, and 6 files in 6 more parts.
2. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Publish to npm** runs .github/scripts/check-docs-commands.mjs, .github/scripts/check-pack-contents.mjs, .github/scripts/check-spdx.mjs and 180 more, builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 10 more, checks packages/storyboard-mcp/server.json, site/astro.config.mjs and site/src/, creates a GitHub release, and uploads storyboard-os.cdx.json to the release.

**Deploy site to GitHub Pages** runs .github/scripts/check-site-dist.mjs, site/scripts/verify-site.mjs, site/astro.config.mjs and 2 more, and deploys the site.

**CodeQL** runs no file this map can see and scans code with CodeQL.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**storyboard-os-mcp** (a command people run) runs packages/storyboard-mcp/src/cli.ts and reaches cinematic-storyboard-domain, marketing-storyboard-domain, rpg-storyboard-domain, screenplay-storyboard-domain, storyboard-core, storyboard-sidecar and storyboard-storage.

**storyboard-os** (a command people run) runs packages/storyboard-sidecar/src/cli.ts and reaches cinematic-storyboard-domain, marketing-storyboard-domain, rpg-storyboard-domain, screenplay-storyboard-domain, storyboard-core and storyboard-storage.

## What breaks what

- **storyboard-core** is imported by 11 parts (cinematic-storyboard, cinematic-storyboard-domain, marketing-storyboard, marketing-storyboard-domain, rpg-storyboard, rpg-storyboard-domain, screenplay-storyboard, screenplay-storyboard-domain, storyboard-app-shell, storyboard-mcp, storyboard-sidecar) and sits on the path of 4 doors.
- **storyboard-storage** is imported by 5 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard, screenplay-storyboard, storyboard-sidecar) and sits on the path of 4 doors.
- **storyboard-canvas** is imported by 5 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard, screenplay-storyboard, storyboard-app-shell) and sits on the path of 2 doors.
- **storyboard-app-shell** is imported by 4 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard, screenplay-storyboard) and sits on the path of 2 doors.
- **cinematic-storyboard-domain** is imported by 2 parts (cinematic-storyboard, storyboard-sidecar) and sits on the path of 4 doors.
- **marketing-storyboard-domain** is imported by 2 parts (marketing-storyboard, storyboard-sidecar) and sits on the path of 4 doors.
- **rpg-storyboard-domain** is imported by 2 parts (rpg-storyboard, storyboard-sidecar) and sits on the path of 4 doors.
- **screenplay-storyboard-domain** is imported by 2 parts (screenplay-storyboard, storyboard-sidecar) and sits on the path of 4 doors.

## What tends to change together

- **packages/cinematic-storyboard-domain/src/version.ts** and **packages/marketing-storyboard-domain/src/version.ts** changed together in 5 of 5 commits, though neither part imports the other.
- **packages/cinematic-storyboard-domain/src/version.ts** and **packages/rpg-storyboard-domain/src/version.ts** changed together in 5 of 5 commits, though neither part imports the other.
- **packages/cinematic-storyboard-domain/src/version.ts** and **packages/storyboard-canvas/src/version.ts** changed together in 5 of 5 commits, though neither part imports the other.
- **packages/cinematic-storyboard-domain/src/version.ts** and **packages/storyboard-core/src/version.ts** changed together in 5 of 5 commits, and the cinematic-storyboard-domain part imports the storyboard-core part.
- **packages/cinematic-storyboard-domain/src/version.ts** and **packages/storyboard-routing/src/version.ts** changed together in 5 of 5 commits, though neither part imports the other.

Confidence is low: fewer than 25 source files reach 10 revisions in the window.

Window: 180 days; a pair counts from 3 shared commits, since 1 source file reaches 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

Every code part is imported by at least one test.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

These are candidates from names and call order, not a judgement.

- **CorruptStoreRecovery** is exported by apps/rpg-storyboard/src/components/projects/CorruptStoreRecovery.tsx (rpg-storyboard) and packages/storyboard-app-shell/src/CorruptStoreRecovery.tsx (storyboard-app-shell); the two look alike.
- **getFrameProgress** is exported by packages/marketing-storyboard-domain/src/project.ts (marketing-storyboard-domain) and packages/rpg-storyboard-domain/src/project.ts (rpg-storyboard-domain); the two look alike.
- **getProjectProgress** is exported by packages/marketing-storyboard-domain/src/project.ts (marketing-storyboard-domain) and packages/rpg-storyboard-domain/src/project.ts (rpg-storyboard-domain); the two look alike.
- **getStaticPaths** is exported by 4 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard and screenplay-storyboard); with the same name in this many parts it is most likely a shared contract, not a copy.
- **humanizeAnnotationType** is exported by packages/marketing-storyboard-domain/src/labels.ts (marketing-storyboard-domain) and packages/screenplay-storyboard-domain/src/labels.ts (screenplay-storyboard-domain); the two look alike.

And 11 more candidates.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, apps/cinematic-storyboard/, apps/marketing-storyboard/, apps/rpg-storyboard/, apps/screenplay-storyboard/, docs/, the repository root and site/. The data in assets/ is written by no code this map names; 4 writes with paths built at run time may land here.

## Where to start

.github/workflows/ci.yml → packages/storyboard-sidecar/src/cli.ts → packages/storyboard-sidecar/src/runner.ts → packages/storyboard-core/src/autoLayout.ts → packages/storyboard-core/src/patchProposal.ts → packages/storyboard-core/src/graph.ts → packages/storyboard-core/src/nest.ts → packages/storyboard-core/src/schema.ts

Read those in order to follow one pull request end to end.

## What this map cannot see

- 4 writes and 13 reads use paths built at run time and are not named here.
- 69 reads go to a path their caller passes, not to this repository.
- 2 reads go to a temporary directory, not to this repository.
- 1 command is built at run time and not followed.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
