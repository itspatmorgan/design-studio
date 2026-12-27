import type { Plugin } from 'vite';
import { dialkit } from 'dialkit/vite';

// DialKit's Save changes: while the dev server runs, its helper writes tuned values into the view that declares them,
// refusing a file changed since the page loaded it. It answers this machine only.
export default function plugins(): Plugin[] {
  return dialkit();
}
