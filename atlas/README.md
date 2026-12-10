# storyboard-os: how it works

Mapped at 2026-12-10 from commit 2b808d5 by Atlas 1.28.0.

## What this is

18 parts, mostly TypeScript (276 files), Astro (34), JavaScript (10), CSS (2) and shell (1). Work enters through 4 doors; the busiest is CI, which reaches 15 parts. It deploys a site to GitHub Pages.

## What changed since 2026-12-10 (fc16200)

- screenplay-storyboard now imports screenplay-storyboard-domain.
- screenplay-storyboard now imports storyboard-app-shell.
- screenplay-storyboard now imports storyboard-canvas.
- And 3 more new imports between parts.
- CI now also runs apps/screenplay-storyboard/astro.config.mjs and apps/screenplay-storyboard/src/.
- Publish to npm now also runs apps/screenplay-storyboard/astro.config.mjs and apps/screenplay-storyboard/src/.
- apps/screenplay-storyboard/src/pages/ is now read by apps/screenplay-storyboard/src/lib/screenplayBoards.test.ts.
- screenplay-storyboard is a new part, drawn from `apps/screenplay-storyboard/**`.
- 27 files added and 5 changed content, across 5 parts.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 16 paths; or by hand. Runs .github/scripts/check-docs-commands.mjs, .github/scripts/check-pack-contents.mjs, .github/scripts/check-site-dist.mjs and 155 more; builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 6 more.
2. **Publish to npm.** When a tag matching `v*` is pushed; when a release is published; or by hand. Runs .github/scripts/check-docs-commands.mjs, .github/scripts/check-pack-contents.mjs, .github/scripts/check-spdx.mjs and 152 more; builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 6 more.
3. **Deploy site to GitHub Pages.** On a push to main touching 6 paths; or by hand. Runs .github/scripts/check-site-dist.mjs, site/astro.config.mjs and site/src/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`7 8 * * 6`), Saturday at 08:07 UTC; or by hand. Runs no file this map can see.

## What happens through CI

1. The workflow runs 5 files in .github, apps/cinematic-storyboard/astro.config.mjs and apps/cinematic-storyboard/src/ in cinematic-storyboard, 16 files in cinematic-storyboard-domain, apps/marketing-storyboard/astro.config.mjs and apps/marketing-storyboard/src/ in marketing-storyboard, 13 files in marketing-storyboard-domain, and 89 files in 10 more parts; it builds packages/cinematic-storyboard-domain/src/index.ts in cinematic-storyboard-domain, packages/marketing-storyboard-domain/src/index.ts in marketing-storyboard-domain, packages/rpg-storyboard-domain/src/index.ts in rpg-storyboard-domain, packages/screenplay-storyboard-domain/src/index.ts in screenplay-storyboard-domain, packages/storyboard-app-shell/src/index.ts in storyboard-app-shell, and 4 files in 4 more parts.
2. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Publish to npm** runs .github/scripts/check-docs-commands.mjs, .github/scripts/check-pack-contents.mjs, .github/scripts/check-spdx.mjs and 152 more, builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 6 more, creates a GitHub release, and uploads storyboard-os.cdx.json to the release.

**Deploy site to GitHub Pages** runs .github/scripts/check-site-dist.mjs, site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

## What breaks what

- **storyboard-core** is imported by 9 parts (cinematic-storyboard, cinematic-storyboard-domain, marketing-storyboard, marketing-storyboard-domain, rpg-storyboard, rpg-storyboard-domain, screenplay-storyboard, screenplay-storyboard-domain, storyboard-app-shell) and sits on the path of 2 doors.
- **storyboard-canvas** is imported by 5 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard, screenplay-storyboard, storyboard-app-shell) and sits on the path of 2 doors.
- **storyboard-app-shell** is imported by 4 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard, screenplay-storyboard) and sits on the path of 2 doors.
- **storyboard-storage** is imported by 4 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard, screenplay-storyboard) and sits on the path of 2 doors.
- **storyboard-routing** is imported by 2 parts (rpg-storyboard, screenplay-storyboard) and sits on the path of 2 doors.
- **cinematic-storyboard-domain** is imported by 1 part (cinematic-storyboard) and sits on the path of 2 doors.
- **marketing-storyboard-domain** is imported by 1 part (marketing-storyboard) and sits on the path of 2 doors.
- **rpg-storyboard-domain** is imported by 1 part (rpg-storyboard) and sits on the path of 2 doors.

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

People write .github/, apps/cinematic-storyboard/, apps/marketing-storyboard/, apps/rpg-storyboard/, apps/screenplay-storyboard/, docs/, the repository root and site/. The data in assets/ is written by no code this map names; 1 write with a path built at run time may land here.

## Where to start

.github/workflows/ci.yml → packages/cinematic-storyboard-domain/src/index.ts → packages/cinematic-storyboard-domain/src/beatStatus.ts → packages/cinematic-storyboard-domain/src/schema.ts → packages/storyboard-core/src/compileTypes.ts

Read those in order to follow one pull request end to end.

## What this map cannot see

- 1 write and 7 reads use paths built at run time and are not named here.
- 18 reads go to a path their caller passes, not to this repository.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
