// Exporting from the app, in a running studio on your computer (the published site draws no files). Whatever is selected
// is exported: visuals on a prototype's Overview (each stands for the version its card shows), a visual's card, or a
// version on its visual's page. Each export goes one of two places, chosen by the action:
// - Download: drawn and handed to the browser (the module's `download` route), one file or a zip, kept nowhere in the
//   studio.
// - Save to cloud: drawn into the prototype's saved exports, which Media keeps in the cloud for everyone with access to
//   the repository, and listed on its Exports page (the `save` route). Only while Media is on, for whoever may change the prototype.
// Either action opens the Export dialog (ExportDialog.tsx), which lists the files and sets the file type, sizes and
// themes, remembered in this browser (useExportSettings).
import { useSyncExternalStore } from 'react';
import { callModule, isEnabled } from '#studio/data';
import { toast } from '#studio/components';
import { FILE_TYPES, fileSize, isFileType, type ExportSettings, type Scale, type Theme } from './exportPlan.ts';
import type { VisualPrototype } from './visuals.ts';

export const canExport = () => import.meta.env.DEV;
/** Saving keeps exports with the prototype in the cloud, which is Media's. */
export const canSave = () => canExport() && isEnabled('media');

const KEY = 'visuals:export-settings';
const DEFAULT: ExportSettings = { type: 'webp', scales: [1], themes: ['light'] };
const listeners = new Set<() => void>();
let current: ExportSettings | undefined;

function read(): ExportSettings {
  if (current) return current;
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ExportSettings> | null;
    const scales = stored?.scales?.filter(s => s === 1 || s === 2) ?? [];
    const themes = stored?.themes?.filter(t => t === 'light' || t === 'dark') ?? [];
    current = {
      type: isFileType(stored?.type) ? stored.type : DEFAULT.type,
      scales: scales.length ? scales : DEFAULT.scales,
      themes: themes.length ? themes : DEFAULT.themes,
    };
  } catch {
    current = DEFAULT;
  }
  return current;
}

/** The file type, sizes and themes exports are drawn at, remembered in this browser. */
export function useExportSettings() {
  const settings = useSyncExternalStore(
    listen => {
      listeners.add(listen);
      return () => void listeners.delete(listen);
    },
    read,
    () => DEFAULT,
  );
  const change = (next: ExportSettings) => {
    current = {
      type: next.type,
      scales: [...next.scales].sort() as Scale[],
      themes: (['light', 'dark'] as Theme[]).filter(t => next.themes.includes(t)),
    };
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      // Not remembered, then.
    }
    listeners.forEach(listen => listen());
  };
  return [settings, change] as const;
}

const request = (versions: string[], settings: ExportSettings) => ({
  versions,
  type: settings.type,
  scales: settings.scales,
  themes: settings.themes,
  base: new URL(import.meta.env.BASE_URL, window.location.origin).href,
});

// "1 WebP", "3 PNGs", "2 files".
const files = (count: number, type?: ExportSettings['type']) =>
  `${count} ${type ? FILE_TYPES[type].label : 'file'}${count === 1 ? '' : 's'}`;
const failed = (error: unknown) => ({
  title: error instanceof Error ? error.message : 'Couldn’t export.',
  type: 'error' as const,
});

type Downloaded = { name: string; type: string; data: string; count: number; bytes: number };

// A download from data the module answered with, kept nowhere.
function hand({ name, type, data }: { name: string; type: string; data: string }) {
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Downloads saved exports as they were saved: one file as itself, several as a zip. `paths` are their places in the
 * studio (SavedExport.path), served by the dev server. */
export function downloadSaved(prototype: VisualPrototype, files: { file: string; path: string }[]) {
  if (files.length === 1) {
    // The dev server serves src/ at the studio's base (Vite's root is src/).
    const href = `${import.meta.env.BASE_URL}${files[0]!.path.replace(/^src\//, '')}`;
    Object.assign(document.createElement('a'), { href, download: files[0]!.file }).click();
    return;
  }
  const done = callModule<Downloaded>('visuals', 'download-saved', {
    item: prototype.studioId,
    files: files.map(f => f.file),
  }).then(answer => {
    hand(answer);
    return answer;
  });
  void toast
    .promise(done, {
      loading: { title: `Zipping ${files.length} files`, type: 'loading' },
      success: ({ name, count, bytes }: Downloaded) => ({
        title: `Downloaded ${count} files in ${name} · ${fileSize(bytes)}`,
      }),
      error: failed,
    })
    .catch(() => {});
}

/** Draws these versions and downloads them: one file, or a zip. `label` names what's exported while it runs. */
export function downloadVisuals(versions: string[], settings: ExportSettings, label: string) {
  const done = callModule<Downloaded>('visuals', 'download', request(versions, settings)).then(answer => {
    hand(answer);
    return answer;
  });
  void toast
    .promise(done, {
      loading: { title: `Getting ${label} ready to download`, type: 'loading' },
      success: ({ name, count, bytes }: Downloaded) => ({
        title:
          count === 1
            ? `Downloaded ${name} · ${fileSize(bytes)}`
            : `Downloaded ${files(count)} in ${name} · ${fileSize(bytes)}`,
      }),
      error: failed,
    })
    .catch(() => {});
}

/** Draws these versions into the prototype's saved exports. `onView` opens its Exports page from the toast. */
export function saveVisuals(
  prototype: VisualPrototype,
  versions: string[],
  settings: ExportSettings,
  label: string,
  onView?: () => void,
) {
  const done = callModule<{ saved: string[]; bytes: number }>('visuals', 'save', {
    ...request(versions, settings),
    item: prototype.studioId,
  });
  void toast
    .promise(done, {
      loading: { title: `Saving ${label} to the cloud`, type: 'loading' },
      success: ({ saved, bytes }: { saved: string[]; bytes: number }) => ({
        title: `Saved ${files(saved.length, settings.type)} to the cloud · ${fileSize(bytes)}`,
        ...(onView && { actionProps: { children: 'View exports', onClick: onView } }),
      }),
      error: failed,
    })
    .catch(() => {});
}

/** Removes saved exports from the prototype. */
export function removeSaved(prototype: VisualPrototype, names: string[]) {
  const done = callModule<{ removed: string[] }>('visuals', 'remove-saved', { item: prototype.studioId, files: names });
  void toast
    .promise(done, {
      loading: { title: `Removing ${files(names.length)}`, type: 'loading' },
      success: ({ removed }: { removed: string[] }) => ({
        title: `Removed ${files(removed.length)} from ${prototype.title}`,
      }),
      error: failed,
    })
    .catch(() => {});
}
