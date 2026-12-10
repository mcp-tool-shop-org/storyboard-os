# storyboard-os: how it works

Mapped at 2026-12-10 from commit 3b3d519 by Atlas 1.28.0.

## What this is

19 parts, mostly TypeScript (287 files), Astro (34), JavaScript (10), CSS (2) and shell (1). Work enters through 5 doors; the busiest is CI, which reaches 16 parts. It deploys a site to GitHub Pages. People run storyboard-os.

## What changed since 2026-12-10 (2b808d5)

- storyboard-sidecar now imports cinematic-storyboard-domain.
- storyboard-sidecar now imports marketing-storyboard-domain.
- storyboard-sidecar now imports rpg-storyboard-domain.
- And 3 more new imports between parts.
- CI now also runs packages/storyboard-sidecar/src/confinement-and-c3.fuzz.test.ts and packages/storyboard-sidecar/src/sidecar.test.ts.
- CI now also builds packages/storyboard-sidecar/src/cli.ts and packages/storyboard-sidecar/src/index.ts.
- Publish to npm now also runs packages/storyboard-sidecar/src/confinement-and-c3.fuzz.test.ts and packages/storyboard-sidecar/src/sidecar.test.ts.
- And 2 more changes to doors.
- packages/cinematic-storyboard-domain/src/index.ts is now read by packages/storyboard-sidecar/vitest.config.ts.
- packages/marketing-storyboard-domain/src/index.ts is now read by packages/storyboard-sidecar/vitest.config.ts.
- packages/rpg-storyboard-domain/src/index.ts is now read by packages/storyboard-sidecar/vitest.config.ts.
- And 5 more new writers and readers of places.
- storyboard-sidecar is a new part, drawn from `packages/storyboard-sidecar/**`.
- 15 files added and 5 changed content, across 4 parts.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 16 paths; or by hand. Runs .github/scripts/check-docs-commands.mjs, .github/scripts/check-pack-contents.mjs, .github/scripts/check-site-dist.mjs and 157 more; builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 8 more.
2. **Publish to npm.** When a tag matching `v*` is pushed; when a release is published; or by hand. Runs .github/scripts/check-docs-commands.mjs, .github/scripts/check-pack-contents.mjs, .github/scripts/check-spdx.mjs and 154 more; builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 8 more.
3. **Deploy site to GitHub Pages.** On a push to main touching 6 paths; or by hand. Runs .github/scripts/check-site-dist.mjs, site/astro.config.mjs and site/src/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`7 8 * * 6`), Saturday at 08:07 UTC; or by hand. Runs no file this map can see.
5. **storyboard-os** (a command people run). Runs packages/storyboard-sidecar/src/cli.ts.

## What happens through CI

1. The workflow runs 5 files in .github, apps/cinematic-storyboard/astro.config.mjs and apps/cinematic-storyboard/src/ in cinematic-storyboard, 16 files in cinematic-storyboard-domain, apps/marketing-storyboard/astro.config.mjs and apps/marketing-storyboard/src/ in marketing-storyboard, 13 files in marketing-storyboard-domain, and 91 files in 11 more parts; it builds packages/cinematic-storyboard-domain/src/index.ts in cinematic-storyboard-domain, packages/marketing-storyboard-domain/src/index.ts in marketing-storyboard-domain, packages/rpg-storyboard-domain/src/index.ts in rpg-storyboard-domain, packages/screenplay-storyboard-domain/src/index.ts in screenplay-storyboard-domain, packages/storyboard-app-shell/src/index.ts in storyboard-app-shell, and 6 files in 5 more parts.
2. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Publish to npm** runs .github/scripts/check-docs-commands.mjs, .github/scripts/check-pack-contents.mjs, .github/scripts/check-spdx.mjs and 154 more, builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 8 more, creates a GitHub release, and uploads storyboard-os.cdx.json to the release.

**Deploy site to GitHub Pages** runs .github/scripts/check-site-dist.mjs, site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**storyboard-os** (a command people run) runs packages/storyboard-sidecar/src/cli.ts and reaches cinematic-storyboard-domain, marketing-storyboard-domain, rpg-storyboard-domain, screenplay-storyboard-domain, storyboard-core and storyboard-storage.

## What breaks what

- **storyboard-core** is imported by 10 parts (cinematic-storyboard, cinematic-storyboard-domain, marketing-storyboard, marketing-storyboard-domain, rpg-storyboard, rpg-storyboard-domain, screenplay-storyboard, screenplay-storyboard-domain, storyboard-app-shell, storyboard-sidecar) and sits on the path of 3 doors.
- **storyboard-storage** is imported by 5 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard, screenplay-storyboard, storyboard-sidecar) and sits on the path of 3 doors.
- **storyboard-canvas** is imported by 5 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard, screenplay-storyboard, storyboard-app-shell) and sits on the path of 2 doors.
- **storyboard-app-shell** is imported by 4 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard, screenplay-storyboard) and sits on the path of 2 doors.
- **cinematic-storyboard-domain** is imported by 2 parts (cinematic-storyboard, storyboard-sidecar) and sits on the path of 3 doors.
- **marketing-storyboard-domain** is imported by 2 parts (marketing-storyboard, storyboard-sidecar) and sits on the path of 3 doors.
- **rpg-storyboard-domain** is imported by 2 parts (rpg-storyboard, storyboard-sidecar) and sits on the path of 3 doors.
- **screenplay-storyboard-domain** is imported by 2 parts (screenplay-storyboard, storyboard-sidecar) and sits on the path of 3 doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since 0 source files reach 10 revisions; the floor rises to 10 when 25 do.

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

And 9 more candidates.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, apps/cinematic-storyboard/, apps/marketing-storyboard/, apps/rpg-storyboard/, apps/screenplay-storyboard/, docs/, the repository root and site/. The data in assets/ is written by no code this map names; 4 writes with paths built at run time may land here.

## Where to start

.github/workflows/ci.yml → packages/cinematic-storyboard-domain/src/index.ts → packages/cinematic-storyboard-domain/src/beatStatus.ts → packages/cinematic-storyboard-domain/src/schema.ts → packages/storyboard-core/src/compileTypes.ts

Read those in order to follow one pull request end to end.

## What this map cannot see

- 4 writes and 9 reads use paths built at run time and are not named here.
- 24 reads go to a path their caller passes, not to this repository.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
