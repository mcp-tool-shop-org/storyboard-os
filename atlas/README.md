# storyboard-os: how it works

Mapped at 2026-12-09 from commit d3395f1 by Atlas 1.28.0.

## What this is

15 parts, mostly TypeScript (190 files), Astro (19), JavaScript (6), CSS (2) and shell (1). Work enters through 4 doors; the busiest is CI, which reaches 12 parts. It deploys a site to GitHub Pages.

## What changed since 2026-12-05 (1bd0bce)

- rpg-storyboard now imports storyboard-storage.
- CI's push trigger now also names `README.md`, `SECURITY.md` and `SHIP_GATE.md`.
- CI now also runs packages/cinematic-storyboard-domain/src/cinematic.fuzz.test.ts, packages/marketing-storyboard-domain/src/marketing.fuzz.test.ts, packages/rpg-storyboard-domain/src/rpg.fuzz.test.ts and 5 more.
- CI now also builds packages/storyboard-storage/src/index.ts.
- And 10 more changes to doors.
- packages/storyboard-storage/ is now read by .github/scripts/check-pack-contents.mjs.
- packages/storyboard-storage/package.json is now read by .github/scripts/check-pack-contents.mjs and .github/workflows/publish.yml.
- site/ is now also read by CONTRIBUTING.md.
- storyboard-storage is a new part, drawn from `packages/storyboard-storage/**`.
- 22 files added and 77 changed content, across 14 parts.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 15 paths; or by hand. Runs .github/scripts/check-pack-contents.mjs, .github/scripts/check-site-dist.mjs, apps/cinematic-storyboard/astro.config.mjs and 111 more; builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 4 more.
2. **Publish to npm.** When a tag matching `v*` is pushed; when a release is published; or by hand. Runs .github/scripts/check-pack-contents.mjs, .github/scripts/publish-package.sh, apps/cinematic-storyboard/astro.config.mjs and 108 more; builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 4 more.
3. **Deploy site to GitHub Pages.** On a push to main touching 6 paths; or by hand. Runs .github/scripts/check-site-dist.mjs, site/astro.config.mjs and site/src/.
4. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`7 8 * * 6`), Saturday at 08:07 UTC; or by hand. Runs no file this map can see.

## What happens through CI

1. The workflow runs .github/scripts/check-pack-contents.mjs and .github/scripts/check-site-dist.mjs in .github, apps/cinematic-storyboard/astro.config.mjs and apps/cinematic-storyboard/src/ in cinematic-storyboard, 14 files in cinematic-storyboard-domain, apps/marketing-storyboard/astro.config.mjs and apps/marketing-storyboard/src/ in marketing-storyboard, 11 files in marketing-storyboard-domain, and 66 files in 7 more parts; it builds packages/cinematic-storyboard-domain/src/index.ts in cinematic-storyboard-domain, packages/marketing-storyboard-domain/src/index.ts in marketing-storyboard-domain, packages/rpg-storyboard-domain/src/index.ts in rpg-storyboard-domain, packages/storyboard-canvas/src/index.ts in storyboard-canvas, packages/storyboard-core/src/index.ts in storyboard-core, and 2 files in 2 more parts.
2. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Publish to npm** runs .github/scripts/check-pack-contents.mjs, .github/scripts/publish-package.sh, apps/cinematic-storyboard/astro.config.mjs and 108 more, builds packages/cinematic-storyboard-domain/src/index.ts, packages/marketing-storyboard-domain/src/index.ts, packages/rpg-storyboard-domain/src/index.ts and 4 more, creates a GitHub release, and uploads storyboard-os.cdx.json to the release.

**Deploy site to GitHub Pages** runs .github/scripts/check-site-dist.mjs, site/astro.config.mjs and site/src/, and deploys the site.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

## What breaks what

- **storyboard-core** is imported by 6 parts (cinematic-storyboard, cinematic-storyboard-domain, marketing-storyboard, marketing-storyboard-domain, rpg-storyboard, rpg-storyboard-domain) and sits on the path of 2 doors.
- **storyboard-canvas** is imported by 3 parts (cinematic-storyboard, marketing-storyboard, rpg-storyboard) and sits on the path of 2 doors.
- **cinematic-storyboard-domain** is imported by 1 part (cinematic-storyboard) and sits on the path of 2 doors.
- **marketing-storyboard-domain** is imported by 1 part (marketing-storyboard) and sits on the path of 2 doors.
- **rpg-storyboard-domain** is imported by 1 part (rpg-storyboard) and sits on the path of 2 doors.
- **storyboard-routing** is imported by 1 part (rpg-storyboard) and sits on the path of 2 doors.
- **storyboard-storage** is imported by 1 part (rpg-storyboard) and sits on the path of 2 doors.
- **.github** is imported by no other part and sits on the path of 3 doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since 0 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

Every code part is imported by at least one test.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

These are candidates from names and call order, not a judgement.

- **getFrameProgress** is exported by packages/marketing-storyboard-domain/src/project.ts (marketing-storyboard-domain) and packages/rpg-storyboard-domain/src/project.ts (rpg-storyboard-domain); the two look alike.
- **getProjectProgress** is exported by packages/marketing-storyboard-domain/src/project.ts (marketing-storyboard-domain) and packages/rpg-storyboard-domain/src/project.ts (rpg-storyboard-domain); the two look alike.
- **getStaticPaths** is exported by 3 parts (cinematic-storyboard, marketing-storyboard and rpg-storyboard); with the same name in this many parts it is most likely a shared contract, not a copy.
- **humanizeConnectionType** is exported by packages/cinematic-storyboard-domain/src/labels.ts (cinematic-storyboard-domain) and packages/marketing-storyboard-domain/src/labels.ts (marketing-storyboard-domain); the two look alike.
- **humanizeFrameType** is exported by packages/cinematic-storyboard-domain/src/labels.ts (cinematic-storyboard-domain) and packages/marketing-storyboard-domain/src/labels.ts (marketing-storyboard-domain); the two look alike.

And 6 more pairs.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, apps/cinematic-storyboard/, apps/marketing-storyboard/, apps/rpg-storyboard/, docs/, the repository root and site/. Nothing in this repository writes to them. The data in assets/ is written by no code in this repository.

## Where to start

.github/workflows/ci.yml → packages/cinematic-storyboard-domain/src/index.ts → packages/cinematic-storyboard-domain/src/beatStatus.ts → packages/cinematic-storyboard-domain/src/schema.ts → packages/storyboard-core/src/density.ts

Read those in order to follow one pull request end to end.

## What this map cannot see

- 1 read uses a path built at run time and is not named here.
- 15 reads go to a path their caller passes, not to this repository.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
