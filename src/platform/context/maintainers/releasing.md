---
title: Releasing
description: Manual acceptance, release tagging, and project deployment.
toc: true
---

A release is a reviewed upstream `main` commit tagged `v<version>`. Merging a release pull request publishes it: [Publish release](../../../../.github/workflows/release.yml) tags the commit and creates the GitHub release once its checks pass. Release preparation does not authorize merging that pull request; obtain the maintainer's direction for it.

## Versions

Set `PLATFORM_VERSION` in `src/platform/core/modules/index.ts` to match the tag. The project is pre-release and imposes no backwards-compatibility baseline. Review public API changes against current consumers and document any manual migration. Module `requires` declarations and stored-file validation still apply.

## Maintainer workspace and distributed source

Build release candidates in a separate clean clone. Keep the maintainer's real profile and private prototypes local; do not copy ignored files or existing build output into the clone. The upstream starter distributes fictional sample profiles, personal usage, and no personal permission grants. `check-starter.js` rejects personal work even when Git ignores it. Installed studios may contain real contributors.

## Release announcement

Publish only when explicitly directed. Before announcement, verify installation from the exact public tag, and prototype interactions, direct links, and reloads in the installed studio. The release pull request moves this repository's installation guide and README prompt to the new tag, and retakes the [README's pictures](../../systems/studio/README.md#platform-brand-assets) when what they show has changed. After publishing, Publish release dispatches the website's `design-studio-release.yml` with the version, which points the website's installation prompts at the tag, checks and builds the site, commits to its `main` and deploys it. That dispatch uses `WEBSITE_DEPLOY_TOKEN` ([Project repository publishing](#project-repository-publishing)).

## Cut a release

1. Review a clean `main` candidate and its `CHANGELOG.md`. Confirm each community contribution credits its contributor. Set the version, date the Unreleased notes under `## <version> (YYYY-MM-DD)`, and start a new empty Unreleased section.
2. In the clean clone, run:

   ```sh
   pnpm install --frozen-lockfile
   pnpm studio sync --check
   pnpm format:check
   node src/platform/node/check/check-starter.js
   pnpm test:release
   pnpm build
   pnpm build:inspect
   ```

3. Exercise the built viewer, including direct prototype links and reloads. Record the candidate commit, results, and limitations for review. Repeat affected checks after changes.
4. Open a release pull request with the version and notes. With explicit release authorization, merge it.
5. Once that commit's `Checks and deployment` run passes, [Publish release](../../../../.github/workflows/release.yml) reads `PLATFORM_VERSION`, and if `v<version>` has no tag yet, tags the commit and publishes a GitHub release titled `<version>` whose notes are that version's `CHANGELOG.md` section. Other pushes to `main` leave releases alone. A missing changelog section fails the run without tagging. It then has the website update its installation prompts, as [Release announcement](#release-announcement) describes. No script edits files or rolls back changes for you.

## After pushing

Verify installation from the exact tag using the [installation guide](../installing.md). If a published release is wrong, cut a new release rather than moving its tag.

Close the loop with contributors whose work shipped, as [Community contributions](community-contributions.md#close-the-loop) describes.

## Project repository publishing

The starter uses Parker Moss, a fictional sample contributor with a bundled illustrated avatar. Maintainer profiles and personal prototypes stay local through checkout-specific Git exclusions. Upstream CI and `check-starter.js` check that distributed source contains only sample profiles and no personal grants or local contributor work. Build releases from a clean clone; see [Maintainer workspace and distributed source](releasing.md#maintainer-workspace-and-distributed-source).

This source repository doesn't publish a site. The website's `/design-studio/` page presents Design Studio, and its former demo addresses lead to its maintainer's own studio.

An isolated ChatGPT Sites fixture validates the optional publishing workflow with approved learning examples. Native Sites updates reuse that fixture's project identity in `.openai/hosting.json` and its URL. Use native Sites tools with static output `dist`, SPA fallback, and the root base path. Retain release ancestry and use the pinned mise environment. Deploy the saved source commit and matching build archive, and verify a successful native deployment result and the actual viewer. Set public access only when authorized; preserve the audience on updates.

The fixture's SPA fallback returns HTML with HTTP 200 for missing assets. Verify referenced assets, browser errors, and direct-link reloads after publication. This provider behavior does not replace the portable [hosting requirements](../publishing.md#serve-updates-reliably).

For any host, install with Node 24 and pnpm 12, run `pnpm build`, and publish `dist/`. Use `pnpm test` for focused regressions or `pnpm build:release` for full release verification. `pnpm build:inspect` reports startup asset size and requests. Your chosen host owns routing, caching, access, and deployment configuration.

The [Checks workflow](../../../../.github/workflows/checks.yml) preserves the required `scope` and `build` checks. Upstream-only checks identify this repository by its permanent GitHub repository ID, `1401250166`, so a repository rename does not disable them. Copies run the same checks.

The `WEBSITE_DEPLOY_TOKEN` Actions secret here is a fine-grained GitHub token with **Actions: Read and write** access to **only** `itspatmorgan/itspatmorgan.com`. A missing token fails the last step of Publish release with a setup message, after the release is published. Pull requests and forks cannot trigger it.

See [Publishing](../publishing.md) for portable hosting, direct-link routing, and access requirements.

## Related contracts

- [Ownership and updates](../ownership.md) describes manual upgrades.
- [Community contributions](community-contributions.md) describes reviewing and crediting outside work.
- [Checks and fixes](checks.md) describes verification.
- [Format versions](../formats.md) describes retained-file validation.
