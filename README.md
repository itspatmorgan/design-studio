<a href="https://itspatmorgan.com/design-studio">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/images/readme-banner-dark.jpg">
    <img src=".github/images/readme-banner-light.jpg" alt="Design Studio. The open-source home for all your prototypes. Beside it, a prototype of a feedback inbox open in the studio, with its views, documents and canvases listed.">
  </picture>
</a>

# Design Studio

An open-source prototype sandbox for designers and product managers who build with agents. You describe what you want, your coding agent builds it, and Design Studio is where you see it, try it, compare it and share it. It all lives in a folder you own.

Prototypes come out with the flexibility of a one-off and the truth of production: your real components, your real rules, and none of the risk of touching your product.

**[Get started](#get-started)** · **[Visit the product page](https://itspatmorgan.com/design-studio)** · **[Read the Manual](src/platform/modules/documentation/pages/index.md)** · **[What’s new](CHANGELOG.md)**

> [!NOTE]
> **Want to look around a real one first?** [studio.itspatmorgan.com](https://studio.itspatmorgan.com) is the personal studio of Patrick Morgan, who created Design Studio. It’s an example of what a studio becomes with use. The prototypes and design systems in it are Patrick’s, and yours starts with simple samples instead.

Design Studio is in early beta.

## A place for the work

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/home-dark.webp">
  <img src=".github/images/home-light.webp" alt="Design Studio’s Home: a greeting, a search, links to Prototypes, Systems and Documentation, and two sample prototypes with pictures of their first screens.">
</picture>

Home shows your work, and search finds any screen, document or component in it. A team can lead with its best prototypes by featuring them.

## Keep the thinking with the work

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/overview-dark.webp">
  <img src=".github/images/overview-light.webp" alt="The Overview of the sample Echo app: cards for its document, its canvas and each of its screens, with the same files listed in the navigation.">
</picture>

A prototype opens on an Overview of everything in it:

- **Views** are working screens, with real states and simulated data that people can click through.
- **Documents** hold the brief, the decisions and the open questions, in Markdown.
- **Diagrams** map a flow or a system, in Mermaid.
- **Canvases** put screens, notes and images side by side, in Excalidraw.

You and your agent read and edit the same files, so what you learn on one screen informs the next.

## Sketch it, then make it real

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/prototype-dark.webp">
  <img src=".github/images/prototype-light.webp" alt="A working feedback inbox in the sample Echo app, with filters, search and a table, beside a list of the prototype’s other screens and states.">
</picture>

Start rough in lo-fi, then ask for the same screen in your product’s styles. Keep the empty, loading and error states beside the main one, and compare directions before you choose.

## Build with your own system

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/system-dark.webp">
  <img src=".github/images/system-light.webp" alt="The Button page in the sample Product system: when to use it, and live examples of its variants, sizes and states.">
</picture>

Bring your React components, theme, assets and product knowledge, and your agent builds every prototype with them. Two sample systems, Product and Marketing, show how it works. Adapt them or replace them.

## Get started

You need a coding agent that can read files and run commands on your computer, such as Claude Code, Codex, Grok Build (formerly Cursor) or Google Antigravity. You don’t need a GitHub account. Give your agent this prompt:

> Install Design Studio from release v0.10.1 using https://github.com/itspatmorgan/design-studio/blob/v0.10.1/src/platform/context/installing.md. Use the repository installation guide without a plugin installer. Help me choose a folder, preserve existing files, and verify the running preview. Then help me open the Design Studio folder in my agent harness.

Then open the new folder in your agent and ask:

> Read AGENTS.md and help me configure my Design Studio. Start with the included examples and show me the running preview.

Prefer to do it yourself? Follow the [installation guide](src/platform/context/installing.md).

## Share one lasting link

Publish your studio and your team opens your work in any browser, with nothing to install. Each prototype has a link that keeps working when you rename or move things, and shows a picture of it in a chat. It’s a static site, so it runs on [Cloudflare](https://developers.cloudflare.com/workers/static-assets/), [Vercel](https://vercel.com/docs/frameworks/frontend/vite), [Netlify](https://docs.netlify.com/build/configure-builds/javascript-spas/) or another static host. Ask your agent:

> Help me publish my Design Studio with [hosting service] so [audience] can explore it. Follow my Design Studio's publishing instructions and guide me through setting up hosting. Review what will be shared and verify the published link.

Studio has no sign-in of its own, so who can open a published studio depends on your host. See [Publishing](src/platform/context/publishing.md).

## It’s yours

- **Your files.** React and TypeScript, Markdown, Mermaid and Excalidraw, in an ordinary folder. Keep it on your computer or in your own private repository. The project never needs access to it.
- **Your team.** Work alone, or turn on Team mode to register contributors and who looks after what. Teammates share changes through Git.
- **Your pace.** Take a new release when you want one. Your agent [reviews the update with you](src/platform/context/installing.md#keep-your-own-repository-and-choose-when-to-update) before anything changes.
- **Your changes.** Change the platform, or [add a module](src/platform/context/modules.md) for something it doesn’t do.

It’s a front-end environment built on React, TypeScript and Tailwind CSS. Prototypes can simulate data and services. Connecting real ones takes more work.

## In use

> “We have essentially replaced Figma with this at Sublime.”
>
> Joe Salowitz, Product Designer at Sublime, [on X](https://x.com/JoeSalowitz/status/2114915923283120187)

Read [how Sublime’s product team uses it](https://itspatmorgan.com/work#design-studio).

These tools from the community pair well with it: [DialKit](https://www.dialkit.dev/) by Josh Puckett, which comes built in for tuning a design by feel, [Stageshow](https://benji.org/stageshow) by Benji Taylor, and [Skills for design engineers](https://emilkowal.ski/skill) by Emil Kowalski.

## Learn more and take part

- [Product page](https://itspatmorgan.com/design-studio): the short version, with films of it at work.
- [Manual](src/platform/modules/documentation/pages/index.md): using and customizing Design Studio.
- [Updating a studio](src/platform/context/ownership.md#updating-a-studio): what’s yours, and how a release arrives.
- [Discussions](https://github.com/itspatmorgan/design-studio/discussions): share what you build and ask questions.
- [Issues](https://github.com/itspatmorgan/design-studio/issues): report a bug or propose a feature.
- [Contributing](CONTRIBUTING.md): how changes get in.

Created by **[Patrick Morgan](https://itspatmorgan.com)**, and shaped by early use with the team at Sublime Security. Follow the thinking behind it at [Unknown Arts](https://www.unknownarts.com/).

## License

[MIT](LICENSE). Includes [Flexoki](https://stephango.com/flexoki) by Steph Ango (MIT) and [Pragmatic drag and drop](https://atlassian.design/components/pragmatic-drag-and-drop) by Atlassian (Apache-2.0).
