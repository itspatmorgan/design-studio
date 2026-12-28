// The studio's media settings: media.config.json at the repository's root, beside studio.config.json, so it belongs to the
// studio and a new Design Studio release never touches it. `pnpm media setup` writes it and its gateway's address; until
// then there's none, and Media does nothing. Every field is written out (README.md, Settings).
import fs from 'node:fs';
import path from 'node:path';

export type Config = {
  formatVersion: 1;
  /** The gateway's address, or "" until setup records it. */
  gateway: string;
  /** The GitHub repository, as owner/name, whose access is access to the media. */
  repo: string;
  /** Its default branch: only the cleanup workflow run from it may delete from the bucket. */
  branch: string;
  /** Who may read: the people with access to the repository, or anyone with a file's address. */
  visibility: 'private' | 'public';
  /** How long a stored file outlives the last commit that uses it, in days, so a revert or an older preview still renders. */
  keepDays: number;
  /** What setup made on Cloudflare. Left out by a studio whose gateway runs somewhere else. */
  cloudflare?: { account: string; bucket: string; worker: string };
};
export const CONFIG_FILE = 'media.config.json';

/** The settings, or undefined for a studio that hasn't set Media up. */
export function readConfig(root: string): Config | undefined {
  const file = path.join(root, CONFIG_FILE);
  if (!fs.existsSync(file)) return undefined;
  let config: unknown;
  try {
    config = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`${CONFIG_FILE} isn’t JSON. Fix it, or remove it and run \`pnpm media setup\`.`);
  }
  const problems = configProblems(config);
  if (problems.length) throw new Error(problems.join(' '));
  return config as Config;
}

export function writeConfig(root: string, config: Config) {
  fs.writeFileSync(path.join(root, CONFIG_FILE), `${JSON.stringify(config, null, 2)}\n`);
}

// Buckets and Workers share these rules on Cloudflare.
const NAME = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

/** What's wrong with the settings, as sentences; empty when they're whole. */
export function configProblems(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [`${CONFIG_FILE} should be an object.`];
  const config = value as Record<string, unknown>;
  const problems: string[] = [];
  const need = (ok: boolean, sentence: string) => void (ok || problems.push(`${CONFIG_FILE}: ${sentence}`));
  const known = ['formatVersion', 'gateway', 'repo', 'branch', 'visibility', 'keepDays', 'cloudflare'];
  need(config.formatVersion === 1, '"formatVersion" should be 1.');
  need(
    config.gateway === '' || (typeof config.gateway === 'string' && isOrigin(config.gateway)),
    '"gateway" should be the gateway’s https:// address with no path, or "" until `pnpm media setup` records it.',
  );
  need(
    typeof config.repo === 'string' && /^[\w.-]+\/[\w.-]+$/.test(config.repo),
    '"repo" should be the GitHub repository, as owner/name.',
  );
  need(
    typeof config.branch === 'string' && !!config.branch.trim(),
    '"branch" should name the repository’s default branch.',
  );
  need(
    config.visibility === 'private' || config.visibility === 'public',
    '"visibility" should be "private" or "public".',
  );
  need(
    Number.isInteger(config.keepDays) && (config.keepDays as number) > 0,
    '"keepDays" should be a whole number of days, at least 1.',
  );
  if (config.cloudflare !== undefined) {
    const { account, bucket, worker } = (config.cloudflare ?? {}) as Record<string, unknown>;
    need(
      typeof account === 'string' && /^([0-9a-f]{32})?$/.test(account),
      '"cloudflare.account" should be the Cloudflare account’s ID, or "" until setup records it.',
    );
    for (const [key, name] of Object.entries({ bucket, worker }))
      need(
        typeof name === 'string' && NAME.test(name),
        `"cloudflare.${key}" should be 3 to 63 lowercase letters, numbers and dashes.`,
      );
  }
  for (const key of Object.keys(config)) need(known.includes(key), `"${key}" isn’t a media setting.`);
  return problems;
}

// An address with nothing after the host, over https (or this computer, for a gateway being tried out).
function isOrigin(text: string) {
  if (!URL.canParse(text)) return false;
  const url = new URL(text);
  return (
    url.origin === text && (url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  );
}

/** The settings with a gateway to talk to, or an error saying how to get one. */
export function readyConfig(root: string): Config {
  const config = readConfig(root);
  if (!config?.gateway) throw new Error('Media isn’t set up yet: run `pnpm media setup`.');
  return config;
}
