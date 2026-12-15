import type { Plugin } from 'vite';
import { dialkit } from 'dialkit/vite';

// DialKit's Save changes: while the dev server runs, its helper writes tuned values into the view that declares them,
// refusing a file changed since the page loaded it. A Codespace's forwarded port reaches the dev server from another
// machine, which DialKit refuses unless allowed; the forwarded port is private to the Codespace's owner.
export default function plugins(): Plugin[] {
  return dialkit({ allowRemote: Boolean(process.env.CODESPACES) });
}
