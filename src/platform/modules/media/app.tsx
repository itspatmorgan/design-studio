// Media in the app: no page of its own, only how hosted files stand, which other pages show beside them
// (ModuleApp.useFileStatus). Local only: the published site has nothing to compare and shows none.
import { useEffect, useState } from 'react';
import { CloudIcon } from '@hugeicons/core-free-icons';
import { callModule, type FileStatus } from '#studio/data';
import type { ModuleApp } from '#studio/ui';
import type { State } from './node/media.ts';

const STATUS: Record<State, FileStatus> = {
  uploaded: { label: 'In the cloud', tone: 'done' },
  'left over': { label: 'In the cloud', tone: 'done' },
  'not uploaded': { label: 'Not in the cloud yet', tone: 'pending' },
  'changed here': { label: 'Changes not in the cloud yet', tone: 'pending' },
  'missing here': { label: 'Not on this computer', tone: 'problem' },
  'out of date': { label: 'Out of date on this computer', tone: 'problem' },
};
const NOT_SET_UP: FileStatus = { label: 'Only on this computer until Media is set up', tone: 'problem' };

// The dev server says when what's uploaded changed (vite.ts), so nothing asks on a timer.
const listeners = new Set<() => void>();
import.meta.hot?.on('media:changed', () => {
  for (const listen of listeners) listen();
});

function useFileStatus(paths: readonly string[]) {
  const key = paths.join('\n');
  const [states, setStates] = useState<Record<string, FileStatus>>({});
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    const listen = () => setChanges(n => n + 1);
    listeners.add(listen);
    return () => void listeners.delete(listen);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `changes` asks again.
  useEffect(() => {
    if (!key) return setStates({});
    let live = true;
    callModule<{ files: Record<string, State>; ready: boolean }>('media', 'status', { paths: key.split('\n') })
      .then(({ files, ready }) => {
        const shown = (state: State) => (!ready && STATUS[state].tone === 'pending' ? NOT_SET_UP : STATUS[state]);
        if (live) setStates(Object.fromEntries(Object.entries(files).map(([file, state]) => [file, shown(state)])));
      })
      .catch(() => live && setStates({}));
    return () => {
      live = false;
    };
  }, [key, changes]);
  return states;
}

export default {
  localOnly: true,
  icon: CloudIcon,
  rail: 'none',
  order: 90,
  useFileStatus,
} satisfies ModuleApp;
