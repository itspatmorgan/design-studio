// The browser this computer draws pictures with: cards' pictures (cover-pictures.ts) and whatever a module draws of its own.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

/** Playwright's browser, one of your own (CHROME_PATH), or the Chrome this computer has. */
export async function openBrowser() {
  const { chromium } = await import('playwright');
  const own = process.env.CHROME_PATH;
  try {
    return await chromium.launch({ executablePath: own || undefined });
  } catch (error) {
    const chrome = own ? undefined : await chromium.launch({ channel: 'chrome' }).catch(() => undefined);
    if (chrome) return chrome;
    throw new Error(
      `No browser to draw with (${(error as Error).message.split('\n')[0]}). Install Chrome, or run pnpm studio covers --browser.`,
    );
  }
}

/** Makes sure this computer has a browser to take pictures with, and gets Playwright's when it has none. */
export async function ensureBrowser(out: { log(message: string): void }): Promise<void> {
  try {
    await (await openBrowser()).close();
    return out.log('covers: this computer has a browser to take pictures with.');
  } catch (error) {
    if (process.env.CHROME_PATH) throw error;
  }
  out.log("covers: no browser to take pictures with, so getting Playwright's.");
  const got = spawnSync('pnpm', ['exec', 'playwright', 'install', '--only-shell', 'chromium'], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (got.status !== 0) throw new Error("Playwright's browser couldn't be downloaded. Install Chrome instead.");
  await (await openBrowser()).close();
  out.log('covers: ready.');
}
