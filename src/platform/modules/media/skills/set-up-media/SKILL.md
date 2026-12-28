---
name: set-up-media
description: Set up Media, which keeps large files in the team's own Cloudflare storage instead of Git, or move it to another host.
---

# Set up Media

Read [src/platform/modules/media/README.md#setup](../../README.md#setup). Setup makes a bucket and a small service in the person's own Cloudflare account, so confirm they want that, and which account, before the first run.

1. Say what they'll do and that you'll do the rest: sign in to Cloudflare, and on a new account turn on R2 (free up to 10 GB, with a payment method on file) and choose a workers.dev name.
2. Run `pnpm media setup`. It stops at each thing only a person can do. Pass on its sentence and link as they are, wait for them, and run it again.
3. Signing in waits for the person for 5 minutes: the command prints a link and a code and carries on once they approve it. Run it where you can read its output while it waits, and give them both right away. If it runs out, run it again.
4. Never ask for a Cloudflare password, API token or payment details in chat, and don't enter them for the person.
5. When it finishes, commit `media.config.json`, `studio.config.json`, `AGENTS.md` and `.github/workflows/media-cleanup.yml`.
6. If the studio publishes, check that its build can download hosted files ([src/platform/modules/media/README.md#publishing](../../README.md#publishing)).
7. Run `pnpm studio covers` against the running studio once, so the pictures this computer already has are kept for everyone.

In a cloud environment, setup needs some hosts allowed, and stops once for a GitHub token the person saves in the environment's own settings ([src/platform/modules/media/README.md#a-cloud-agent](../../README.md#a-cloud-agent)). Give them the README's link and the gateway's host. If a name is taken, use `--name` rather than reusing something the account already has.

For storage other than Cloudflare, follow [src/platform/modules/media/README.md#another-host](../../README.md#another-host): port the gateway, run `pnpm media test --gateway <address>` until every rule passes, then `pnpm media setup --gateway <address>`.
