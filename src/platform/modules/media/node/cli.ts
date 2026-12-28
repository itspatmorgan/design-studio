// pnpm media            lists hosted files and whether each is uploaded, missing here, or changed here
// pnpm media setup      sets up where the files are kept, as far as it can, and says what a person has to do; run it again to
//                       carry on. --check looks and makes nothing; --account, --name and --gateway are in the README
// pnpm media push       uploads hosted files the manifests don't have yet (what the dev server does on its own)
//                       A file named after it goes up whatever its state
// pnpm media pull       downloads hosted files missing here (what the dev server and the build do on their own)
// pnpm media test       checks that the gateway does what Media needs
// pnpm media prune      what's stored, what's still used, and what nothing reaches any more; --apply deletes that (the
//                       weekly cleanup workflow does), Admins only
// pnpm media purge <file> --yes   deletes one hosted file everywhere now, for something shared by mistake; Admins only
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { moduleBuilds } from '../../../node/lib/module-builds.js';
import { count, prune, purge } from './cleanup.ts';
import { Stop } from './cloudflare.ts';
import { CONFIG_FILE, readyConfig } from './config.ts';
import { testGateway } from './conformance.ts';
import { pull, push, status } from './media.ts';
import { setup } from './setup.ts';

const root = process.cwd();
const USAGE = `pnpm media                       hosted files, and where each one is
pnpm media setup [--check]       set up where they are kept, or see what's left to do
pnpm media push | pull           upload or download what's missing
pnpm media test                  check the gateway
pnpm media prune [--apply]       what's stored that nothing uses
pnpm media purge <file> --yes    delete one file everywhere now`;

const on = () => moduleBuilds().some(([id]: [string, unknown]) => id === 'media');

const commands: Record<string, () => Promise<void>> = {
  async list() {
    const rows = await status(root);
    if (!rows.length) console.log('media: no hosted files. Put files in a folder named hosted-media/ to host them.');
    for (const row of rows)
      console.log(`${row.state.padEnd(13)} ${(row.size / 1024 / 1024).toFixed(1).padStart(7)} MB  ${row.file}`);
  },
  async setup() {
    const { check, account, name, gateway } = values;
    // First, since only an Admin may: better to hear that before anything is made on Cloudflare.
    if (!check && !on())
      try {
        execFileSync('pnpm', ['--silent', 'studio', 'enable', 'media'], { stdio: 'inherit' });
      } catch {
        throw new Error('Media couldn’t be turned on (above), so nothing was set up.');
      }
    await setup(root, { check, account, name, gateway });
    console.log(
      check
        ? 'media: everything is set up.'
        : `media: ready. Commit what changed (${CONFIG_FILE}, studio.config.json and .github/workflows/media-cleanup.yml), then put a file in any hosted-media/ folder.`,
    );
  },
  async push() {
    console.log(
      `media: ${await push(root, { gateway: readyConfig(root).gateway }, target ? [path.resolve(root, target)] : undefined)} uploaded.`,
    );
  },
  async pull() {
    console.log(`media: ${await pull(root, { gateway: readyConfig(root).gateway })} pulled.`);
  },
  async test() {
    const { gateway, visibility } = values.gateway
      ? { gateway: values.gateway, visibility: 'private' as const }
      : readyConfig(root);
    const results = await testGateway(gateway.replace(/\/+$/, ''), visibility);
    for (const { rule, problem, untried } of results)
      console.log(problem ? `✗ ${rule}. ${problem}` : untried ? `? ${rule}. ${untried}` : `✓ ${rule}`);
    if (results.some(result => result.problem)) process.exitCode = 1;
  },
  async prune() {
    const config = readyConfig(root);
    const report = await prune(root, config, Boolean(values.apply));
    console.log(`media: ${count(report.stored)} in the bucket.`);
    console.log(
      `  ${count(report.inUse)} in use by a branch, a commit from the last ${config.keepDays} days, or this copy`,
    );
    console.log(`  ${count(report.recent)} unused, kept until ${config.keepDays} days old`);
    console.log(
      `  ${count(report.removable)} unused: ${values.apply ? 'deleted' : 'deleted by the next cleanup, or `pnpm media prune --apply`'}`,
    );
    const { pictures } = report;
    console.log(`media: ${count(pictures.stored)} of cards’ pictures.`);
    console.log(`  ${count(pictures.inUse)} wanted by a card here`);
    console.log(`  ${count(pictures.recent)} not wanted, kept until ${config.keepDays} days old`);
    console.log(
      `  ${count(pictures.removable)} not wanted: ${values.apply ? 'deleted' : 'deleted by the next cleanup'}`,
    );
  },
  async purge() {
    if (!target) throw new Error('Name the hosted file: pnpm media purge <file> --yes');
    const { done } = await purge(root, target, readyConfig(root), Boolean(values.yes));
    if (done)
      console.log(`media: ${target} is deleted here, from its manifest and from the bucket. Commit the manifest.`);
    else {
      console.log(
        `media: this deletes ${target} everywhere now: here, from its manifest, and from the bucket. Older commits`,
      );
      console.log('that list it will show it as missing. To go ahead: pnpm media purge <file> --yes');
    }
  },
};

let values: { check?: boolean; apply?: boolean; yes?: boolean; account?: string; name?: string; gateway?: string } = {};
let target: string | undefined;
try {
  const { values: flags, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      check: { type: 'boolean' },
      apply: { type: 'boolean' },
      yes: { type: 'boolean' },
      account: { type: 'string' },
      name: { type: 'string' },
      gateway: { type: 'string' },
    },
  });
  values = flags;
  target = positionals[1];
  const command = commands[positionals[0] ?? 'list'];
  if (!command) throw new Error(`There's no \`pnpm media ${positionals[0]}\`.\n${USAGE}`);
  // Setup turns it on.
  if (!on() && command !== commands.setup)
    throw new Error('Media is off. Set it up, which turns it on: pnpm media setup');
  await command();
} catch (e) {
  if (e instanceof Stop)
    console.error(
      values.check
        ? `\nNot set up yet: ${e.message}\nTo go on, run \`pnpm media setup\`.`
        : `\nNext, for you:\n${e.message}\n\nThen run \`pnpm media setup\` again.`,
    );
  else console.error(`media: ${(e as Error).message}`);
  process.exitCode = 1;
}
