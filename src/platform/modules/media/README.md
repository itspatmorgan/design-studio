# Media contract

An optional module that keeps large media (video, recordings, big images, exports) in storage your team owns instead of Git. Its registered ID is `media`; it appears as **Media** under Prototype tools in Studio settings, and is off until it's set up. A file stays at its usual path, so code imports it and documents link to it as usual, and Git holds a small manifest. Access follows the repository: whoever can work on it sees its media, with no keys of their own.

## Use

Put a file in a folder named `hosted-media/`, anywhere under `src/` or `public/`:

```
src/prototypes/ana/onboarding/hosted-media/walkthrough.mp4    import clip from './hosted-media/walkthrough.mp4'
public/hosted-media/launch.mp4                                 served at /hosted-media/launch.mp4
```

- **While `pnpm dev` runs**, a file saved there is uploaded and recorded in the folder's `media.json`. Commit `media.json` and the `.gitignore` Media writes beside it, which keeps the files themselves out of Git. Deleting a file drops it from the manifest.
- **`pnpm dev` and `pnpm build` download** any hosted file that's missing before anything reads it, so a fresh clone, a cloud agent and CI need no step. The dev server opens without a file it can't get, and says so. A build for publishing stops instead.
- **`pnpm check`** fails while a hosted file isn't uploaded, so a commit can't leave other clones without it.
- **An image added to a canvas** goes to its prototype's `hosted-media/`, at up to 25 MB, instead of `images/` in Git.
- **Cards' and canvases' pictures** are kept too, so each is taken once for everyone ([Cards' pictures](#cards-pictures)).

| Command | What it does |
| --- | --- |
| `pnpm media` | Lists hosted files: uploaded, not uploaded, missing here, changed here, out of date, or left over (below). |
| `pnpm media setup` | Sets up where files are kept, and turns Media on. `--check` only looks. |
| `pnpm media push`, `pnpm media pull` | Uploads or downloads what's missing. The dev server does both on its own, so these are for jobs without one. |
| `pnpm media test` | Checks that the gateway does what Media needs. |
| `pnpm media prune` | Shows what's stored and what nothing uses. `--apply` deletes that, as the weekly cleanup does. Admins of the repository only. |
| `pnpm media purge <file> --yes` | Deletes one file everywhere now, for something shared by mistake. Admins of the repository only. |

Switching branches, or pulling a teammate's change, leaves hosted files where they were, since Git ignores them. Media knows which versions are already in the bucket (`node_modules/.cache/studio-media/`), so it treats them the way Git treats its own:

- A version your branch has replaced is **out of date**, and the next `pnpm dev`, `pnpm build` or `pnpm media pull` replaces it.
- A file your branch doesn't have is **left over**. It stays, and isn't added to the branch. `pnpm media push <file>` adds it.
- Work that exists only here is never replaced: a file **changed here** stays, with a note, until you upload it or delete it.

Each file can be up to 100 MB, Cloudflare's limit for one request. Files are stored by their SHA-256 hash, so the same file is stored once, and a move or rename changes only the manifest.

## Cards' pictures

Cards, canvases and shared links show pictures of pages ([Covers](../prototypes/README.md#covers)). Without Media each computer takes its own. With it, a picture one person's dev server or `pnpm studio covers` takes is kept in the bucket, and everyone else's `pnpm dev` and `pnpm build` fetch it ([node/pictures.ts](node/pictures.ts)). So a fresh clone, a cloud agent with no browser and the published site have them from the start.

A picture is named by the key of what it was drawn from, so nothing about it is in Git, and an edit simply asks for another name. One that can't be fetched or kept never stops anything: the card draws its page live, or the picture is taken again.

## Marks beside files

On a prototype's Overview and wherever another module shows a file, a hosted file says where it stands: in the cloud, not there yet, changed since, or not on this computer. The platform asks for this with `useFileStatus` ([app.tsx](app.tsx)), so a module that saves files needs to know nothing about Media, and shows no marks without it.

## Setup

One person does this once, with `pnpm media setup`; everyone else needs nothing. It goes as far as it can and stops at the first thing only a person can do, with the page to do it on. Run it again to carry on. What a person does:

1. Sign in to Cloudflare. Setup shows a link and a code to approve in any browser within 5 minutes, so it works from a cloud agent too. A free account is enough.
2. Turn on R2, Cloudflare's storage. The first 10 GB are free, and Cloudflare asks for a payment method.
3. On a new Cloudflare account, choose its workers.dev name.

Setup finds the repository and its default branch, makes a private bucket, deploys the gateway, tries it with a small file, writes `media.config.json` and the cleanup workflow, and turns Media on. Commit those. It names the bucket and the gateway after the repository, and never takes over one it didn't make; `--name` picks another name, and `--account <id>` picks between Cloudflare accounts.

The studio has to be on GitHub, and the person needs push access there. Setup uses Cloudflare's command line, Wrangler, fetched when it runs and never installed in the studio.

Run it again after taking a Design Studio release that changes the gateway, or after changing a setting: it deploys only when something it runs with changed. `pnpm media setup --check` says whether it needs to.

### A cloud agent

An agent on your own computer uses your GitHub sign-in and needs nothing more. One in the cloud usually needs two things added to its environment:

- **Network.** Media reaches the gateway's own address (`gateway` in `media.config.json`, ending in `workers.dev`). Setup also reaches `api.cloudflare.com`, `dash.cloudflare.com` and `api.github.com`.
- **A GitHub token for the gateway.** Many cloud agents, Claude Code among them, keep your real GitHub sign-in out of the environment and use it only for GitHub itself, so the gateway has nothing to check. [Make a token](https://github.com/settings/personal-access-tokens/new?name=Studio+media&description=Lets+a+cloud+agent+read+and+upload+the+studio%27s+media&contents=write) for the studio's repository only, with **Contents: Read and write**, and give it to the environment, never to the chat:
  - Claude Code: in the environment's settings, under **Network secrets**, add a **Bearer** secret with the token as its value and the gateway's host as its website. This allows that host too.
  - Others: save it as the secret `GITHUB_TOKEN`, if the agent lets you.

`pnpm media setup --check` says whether the gateway accepts it. Setup itself makes the gateway first, so a cloud agent running it stops once for the token when the address is known.

## Settings

`media.config.json`, beside `studio.config.json`. Setup writes it, and `pnpm check` validates it.

| Field | What it is |
| --- | --- |
| `formatVersion` | `1`. |
| `gateway` | The gateway's address. `""` while setup is unfinished. |
| `repo` | The GitHub repository whose access is access to the media, as `owner/name`. |
| `branch` | Its default branch. A workflow run from it may keep pictures, and only its cleanup workflow may delete. |
| `visibility` | `"private"`: only the repository's people read. `"public"`: anyone with a file's address reads. Uploading always needs push access. |
| `keepDays` | How long a stored file outlives the last commit that uses it, in days. |
| `cloudflare` | The `account`, `bucket` and `worker` setup made. Left out when the gateway runs somewhere else. |

## Access

The gateway ([gateway/worker.js](gateway/worker.js)) is the only way into the bucket. Studio sends it a credential this machine already has, in this order: a GitHub Actions token in CI, `GITHUB_TOKEN` or `GH_TOKEN`, `gh auth token`, then Git's credential helper for github.com.

- A GitHub token is checked with GitHub, and the answer is reused for 5 minutes under the token's hash. The token itself is never stored. Uploading needs push access. Reading needs read access on a private repository, and **push access on a public one**, since everyone can read that.
- A GitHub Actions token (OIDC, `id-token: write`) reads when it comes from the studio's own repository. A fork's pull request gets none, so its build can't include hosted files.
- Keeping a picture needs push access too, or a GitHub Actions token from a workflow run of the default branch, started by a push, a schedule or by hand. So the pictures a deploy takes reach everyone, and a pull request's don't.
- Listing and deleting need an Admin of the repository, or the cleanup workflow run from the default branch, so a branch can't change what it deletes.

The published site carries copies of the images and other files it uses, so those are as public as the site. It plays video and sound from the gateway, at addresses that need no sign-in ([Publishing](#publishing)). Whoever may read a file may ask for its address, as they could publish a copy.

## Publishing

The build needs a credential the gateway accepts, and so does `pnpm studio covers` after it, to keep the pictures it takes. GitHub Actions has one: give the job that builds `permissions: id-token: write` with `contents: read`, as the `build` job in `.github/workflows/checks.yml` has. A host that builds from the repository by itself, such as Cloudflare Workers Builds, Netlify or Vercel, needs a `GITHUB_TOKEN` secret that can read the repository (push, for a public one), or a build that runs in GitHub Actions.

### Video, sound and very large files

A published site carries copies of its hosted images and other files. Video, sound and any file over 25 MB stay in the bucket, and the site plays them from the gateway ([node/links.ts](node/links.ts)). Many hosts take only small files (Cloudflare Workers, 25 MB each), and Safari plays only from a server that answers for part of a file, which many hosts don't. The gateway does, so video works the same wherever the site is hosted, and deploys stay small.

- **Import the file as usual.** In a published build the import gives its address on the gateway, and on your computer the file itself. This is for files a view imports, `?url` included. One in `public/`, or named in CSS or with `new URL()`, is copied into the site like any other file.
- **Anyone with that address can play the file**, as with a file on a public site, until it's deleted. If your site needs a sign-in, the page does and the address doesn't: keep video that must stay private out of a published prototype. The address is signed, so knowing a file's hash isn't enough to find it.
- **A page that reads a video's picture or a file's sound**, such as one that draws a video into a canvas or passes sound through Web Audio (`createMediaElementSource`), needs `crossOrigin="anonymous"` on the `<video>` or `<audio>`, set before its `src`, since the file comes from another address. Without it the canvas refuses the picture and the sound is silent, in the published site only.
- A published site keeps playing a file while something still uses it ([Deleting](#deleting)). A site published from a branch that's gone loses its video `keepDays` later.

## Deleting

Deleting a hosted file takes it out of the project at once, and out of the bucket once nothing can reach it ([node/cleanup.ts](node/cleanup.ts)). A stored file is kept while a `media.json` lists it at the tip of any branch, in a commit from the last `keepDays` days or the one before it, or in the working copy, and while it's younger than `keepDays`. So a revert or an older preview still works for that long. The workflow setup writes, `.github/workflows/media-cleanup.yml`, deletes the rest every week.

For something that must go now, an Admin runs `pnpm media purge <file> --yes`. Older commits that list it then show it as missing.

A card's picture is kept while a card in the default branch wants it, and while it's younger than `keepDays`. One that went is taken again when something wants it.

## Another host

Setup covers Cloudflare. A team that must keep files elsewhere, such as Amazon S3, Google Cloud Storage or its own servers, writes a gateway and points Media at it. Everything else works the same.

A gateway is a small web service that answers these, over https:

| Request | Answer |
| --- | --- |
| `GET /access` | What the caller may do: `{ "read", "write", "pictures", "remove", "public" }`, each true or false. Answers everyone, with no credential too. |
| `GET` or `HEAD /files/<sha256>` | The file's bytes, or 404. |
| `GET /links/<sha256>.<ext>` | For anyone who may read the file: `{ "address" }`, where it plays without a credential until it's deleted, the same each time. The address answers range requests, as the type its extension names, to any site (`access-control-allow-origin: *`). |
| `PUT /files/<sha256>` | Stores the body. Refuses bytes whose SHA-256 isn't the one named. |
| `DELETE /files/<sha256>` | Deletes a file. |
| `GET /files?cursor=` | What's stored, a page at a time: `{ "files": [{ "sha256", "size", "uploaded" }], "cursor" }`, with `cursor` null on the last page. |
| `GET`, `HEAD`, `PUT` or `DELETE /pictures/<name>` | The same for a card's picture, named `<64 hex characters>-<version>.webp` or `.jpg`. A `PUT` replaces what's there. |
| `GET /pictures?cursor=` | What's kept: `{ "pictures": [{ "name", "size", "uploaded" }], "cursor" }`. |

The credential comes as `Authorization: Bearer <token>`: a GitHub token, or a GitHub Actions OIDC token whose audience is the gateway's address. Refuse anyone else with 401 or 403, and follow the rules in [Access](#access). [gateway/worker.js](gateway/worker.js) is a complete one in under 400 lines of standard web code; only its `env.MEDIA` calls belong to Cloudflare. Your agent can port it.

Then:

```sh
pnpm media test --gateway https://media.example.com    # each rule, and what's wrong
pnpm media setup --gateway https://media.example.com   # tests it, then uses it
```

A studio that already has hosted files moves them: setup downloads what's missing from the old gateway and uploads everything to the new one.

## Turning it off

Hosted files live only in the bucket, so with Media off a clone without them couldn't build what uses them. Turning it off or removing it is refused while any manifest lists files ([uses.ts](uses.ts)): download them (`pnpm media pull`), move them out of their `hosted-media/` folders, and update what links to them first. The bucket and the gateway stay in your Cloudflare account until you delete them there.

## Implementation

- `node/media.ts`: manifests, hashing, credentials, upload and download. Each change edits only its own entry in `media.json` as it stands on disk, under a short lock, so `pnpm media push` can run beside the dev server.
- `node/kept.ts`: which versions this copy has already uploaded or downloaded, to tell new work from what a branch left behind.
- `node/links.ts`: which files a published site plays from the gateway, and their addresses.
- `node/pictures.ts`: fetches and keeps cards' pictures for the platform (`pictures` in `build.ts`).
- `node/network.ts`: how requests reach the gateway: through the proxy a cloud agent's network names, and with time to connect while a build keeps Node busy.
- `node/config.ts`: the settings. `node/setup.ts` and `node/cloudflare.ts`: setup, and what it asks of Cloudflare. `node/conformance.ts`: the gateway's test. `node/cleanup.ts`: `prune` and `purge`. `node/cli.ts`: `pnpm media`.
- `build.ts` downloads before the manifest is built (`prepare`), and tells the platform which folders it keeps (`keeps`). `vite.ts` uploads on save, gives a build the addresses of what the gateway plays, and keeps the bookkeeping files out of `dist/`. `check.ts` and `uses.ts` are above.
- `workflows/media-cleanup.yml` is copied into the studio by setup and is the studio's from then on.

After changing the gateway or its settings, run `node --test "src/platform/modules/media/**/*.test.*"`: setup's tests deploy the real gateway to a stand-in Cloudflare.
