import path from 'node:path';
import type { ModuleUses } from '#studio/module';
import { hostedFolders, readManifest } from './node/media.ts';

// Hosted files live only in the bucket, so with Media off or gone a clone without them couldn't build what uses them.
const uses: ModuleUses = ({ root }) => {
  const folders = hostedFolders(root).filter(folder => Object.keys(readManifest(folder).files).length);
  if (!folders.length) return [];
  const count = folders.reduce((n, folder) => n + Object.keys(readManifest(folder).files).length, 0);
  const named = folders.slice(0, 3).map(folder => path.relative(root, folder));
  return [
    `Media still hosts ${count} file${count === 1 ? '' : 's'} in ${named.join(', ')}${folders.length > 3 ? ` and ${folders.length - 3} more folders` : ''}. Run pnpm media pull, then move them out of their hosted-media/ folders (and update what links to them) before turning Media off.`,
  ];
};

export default uses;
