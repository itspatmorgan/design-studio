// What setup asks of Cloudflare: sign in, find the account, and make the bucket and the gateway, all through Wrangler,
// Cloudflare's own command line. Wrangler is fetched when setup runs, so a studio that never sets Media up doesn't carry it.
// Everything a person has to do in Cloudflare's dashboard stops with a sentence and the page to do it on (Stop).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { Config } from './config.ts';

const WRANGLER = 'wrangler@4.177.0';
const WORKER = fileURLToPath(new URL('../gateway/worker.js', import.meta.url));

/** Setup can't go on until a person does something. The message says what, and where. */
export class Stop extends Error {}

/** Runs a Wrangler command for an account and returns what it printed. `shown` lets a person see and answer it. */
export type Wrangler = (
  args: string[],
  options?: { account?: string; shown?: boolean },
) => { ok: boolean; output: string };

export const wrangler: Wrangler = (args, { account, shown = false } = {}) => {
  const run = spawnSync('pnpm', ['--silent', 'dlx', WRANGLER, ...args], {
    encoding: 'utf8',
    // Away from the studio, so a wrangler.jsonc it publishes with doesn't answer for these commands.
    cwd: os.tmpdir(),
    stdio: shown ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      WRANGLER_HIDE_BANNER: 'true',
      WRANGLER_SEND_METRICS: 'false',
      ...(account && { CLOUDFLARE_ACCOUNT_ID: account }),
    },
  });
  if (run.error) throw run.error;
  return { ok: run.status === 0, output: `${run.stdout ?? ''}${run.stderr ?? ''}` };
};

export type Account = { id: string; name: string };

/** The Cloudflare accounts this machine is signed in to, or undefined when it isn't. */
export function accounts(run: Wrangler): Account[] | undefined {
  const { output } = run(['whoami', '--json']);
  const json = output.slice(output.indexOf('{'), output.lastIndexOf('}') + 1);
  let who: { loggedIn?: boolean; accounts?: Account[] };
  try {
    who = JSON.parse(json);
  } catch {
    throw failed('asking Cloudflare who is signed in', output);
  }
  return who.loggedIn ? (who.accounts ?? []) : undefined;
}

/** Whether the account has this bucket. Stops when R2, Cloudflare's storage, isn't turned on. */
export function hasBucket(run: Wrangler, account: string, bucket: string): boolean {
  const { ok, output } = run(['r2', 'bucket', 'info', bucket], { account });
  if (ok) return true;
  if (/code: 10042/.test(output))
    throw new Stop(
      `Turn on R2, Cloudflare's storage: https://dash.cloudflare.com/${account}/r2/overview\nThe first 10 GB are free, and Cloudflare asks for a payment method.`,
    );
  if (/code: 10006/.test(output)) return false;
  throw failed(`looking for the bucket ${bucket}`, output);
}

export function createBucket(run: Wrangler, account: string, bucket: string) {
  const { ok, output } = run(['r2', 'bucket', 'create', bucket], { account });
  if (!ok) throw failed(`making the bucket ${bucket}`, output);
}

/** Whether the account has a Worker by this name. */
export function hasWorker(run: Wrangler, account: string, worker: string): boolean {
  const { ok, output } = run(['deployments', 'list', '--name', worker, '--json'], { account });
  if (ok) return true;
  if (/code: 10007/.test(output)) return false;
  throw failed(`looking for the Worker ${worker}`, output);
}

/** Which gateway these settings deploy: it changes with the gateway's code and with every setting it runs with. */
export function gatewayVersion(config: Config): string {
  const parts = [fs.readFileSync(WORKER, 'utf8').replace(/\r\n/g, '\n'), config.repo, config.branch, config.visibility];
  return crypto.createHash('sha256').update(parts.join('\0')).digest('hex').slice(0, 12);
}

/** Deploys the gateway and returns its address. */
export function deployGateway(run: Wrangler, config: Config): string {
  const { account, bucket, worker } = config.cloudflare!;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-media-'));
  const file = path.join(dir, 'wrangler.json');
  fs.writeFileSync(
    file,
    JSON.stringify({
      name: worker,
      main: WORKER,
      compatibility_date: '2026-12-01',
      workers_dev: true,
      r2_buckets: [{ binding: 'MEDIA', bucket_name: bucket }],
      vars: {
        REPO: config.repo,
        VISIBILITY: config.visibility,
        BRANCH: config.branch,
        VERSION: gatewayVersion(config),
      },
    }),
  );
  try {
    // The gateway is one plain file, so there's nothing to bundle.
    const { ok, output } = run(['deploy', '--no-bundle', '--config', file], { account });
    if (/register a workers\.dev subdomain/i.test(output))
      throw new Stop(
        `Choose this account's workers.dev name, which the gateway's address uses: https://dash.cloudflare.com/${account}/workers/onboarding`,
      );
    if (!ok) throw failed('deploying the gateway', output);
    const gateway = output.match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
    if (!gateway) throw failed('finding the gateway’s address', output);
    return gateway;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Wrangler's own words, without its log file and color codes.
function failed(doing: string, output: string) {
  const said = output
    // biome-ignore lint/suspicious/noControlCharactersInRegex: color codes start with one
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\n')
    .filter(line => line.trim() && !/Logs were written to|^\s*🪵/.test(line))
    .slice(-12)
    .join('\n');
  return new Error(`Cloudflare refused while ${doing}:\n${said}`);
}
