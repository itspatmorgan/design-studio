// The Export dialog: what an export will write and where it goes, before anything is drawn. Opened by Download or Save to
// cloud (requestExport) from a prototype's Overview, a visual's card menu, or a version on its visual's page; Overview and
// the visual's page each mount one. It sets the file type (one of three), sizes and themes (any, as checkboxes), remembered in this browser, and below them
// lists every file they make (each chosen version at each of its formats, sizes and themes) by name and pixel size. The
// plan is exportPlan.ts's, the same one the drawing follows (node/export.ts), so the list is what's downloaded or saved.
// Saving says once, in the footer, how many files replace one already saved.
import { useMemo, useSyncExternalStore } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { CloudUploadIcon, Download01Icon } from '@hugeicons/core-free-icons';
import { useManifest } from '#studio/data';
import { Button, Checkbox, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '#studio/components';
import { cn } from '#studio/runtime';
import { FORMATS } from './lib/formats.ts';
import { FILE_TYPES, planExport, type FileType, type Scale, type Theme } from './exportPlan.ts';
import { downloadVisuals, saveVisuals, useExportSettings } from './exporting.ts';
import { data } from './shared.tsx';
import type { VisualPrototype } from './visuals.ts';

type Request = {
  /** The dialog that answers it (ExportDialog's `from`), where a page mounts more than one. */
  from?: string;
  destination: 'download' | 'save';
  prototype: VisualPrototype;
  /** Version IDs. */
  versions: string[];
  /** What's exported, in a few words: "Hero v01", "3 visuals". */
  label: string;
  /** Opens the prototype's Exports page, from the toast once saved. */
  onView?: () => void;
};

// One request at a time, from wherever it was chosen.
let request: Request | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => (listeners.add(listener), () => listeners.delete(listener));
const setRequest = (next: Request | null) => {
  request = next;
  listeners.forEach(listener => listener());
};
/** Opens the Export dialog to download these versions, or save them to their prototype. */
export const requestExport = (next: Request) => setRequest(next);

const SEGMENT =
  'h-7 rounded-md px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring';
const segment = (on: boolean) =>
  cn(SEGMENT, on ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground');

/** One of several, as a segmented control. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange(value: T): void;
}) {
  return (
    <div role='radiogroup' aria-label={label} className='flex w-fit gap-0.5 rounded-lg bg-muted p-0.5'>
      {options.map(option => (
        <button
          key={option.value}
          type='button'
          role='radio'
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={segment(option.value === value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Any of several, as checkboxes, so it doesn't read as a one-of choice: a file for each one that's on. The last one on
 * can't be turned off, since an export needs at least one. */
function Checks<T extends string | number>({
  label,
  values,
  options,
  onChange,
}: {
  label: string;
  values: T[];
  options: { value: T; label: string }[];
  onChange(values: T[]): void;
}) {
  return (
    <div role='group' aria-label={label} className='flex h-8 items-center gap-5'>
      {options.map(option => {
        const on = values.includes(option.value);
        return (
          <label key={option.value} className='flex items-center gap-2 text-sm'>
            <Checkbox
              checked={on}
              disabled={on && values.length === 1}
              onCheckedChange={checked =>
                onChange(checked ? [...values, option.value] : values.filter(value => value !== option.value))
              }
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}

/** A setting: its name on the left, the control and any note on the right, so the three line up as a form. */
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className='grid grid-cols-[4.5rem_1fr] items-start gap-x-3'>
      <span className='text-sm leading-8 text-muted-foreground'>{label}</span>
      <div className='grid gap-1'>
        {children}
        {hint && <p className='text-xs text-muted-foreground'>{hint}</p>}
      </div>
    </div>
  );
}

export function ExportDialog({ from }: { from?: string }) {
  const current = useSyncExternalStore(subscribe, () => (request?.from === from ? request : null));
  const manifest = useManifest();
  const [settings, setSettings] = useExportSettings();
  const index = data(manifest);
  const files = useMemo(() => {
    if (!current || !index) return [];
    try {
      return planExport(index, current.versions, settings);
    } catch {
      return [];
    }
  }, [current, index, settings]);
  const close = () => setRequest(null);
  const saving = current?.destination === 'save';
  const already = new Set(saving ? current.prototype.saved.map(entry => entry.file) : []);
  const replacing = files.filter(file => already.has(file.name)).length;
  const count = files.length === 1 ? '1 file' : `${files.length} files`;

  const run = () => {
    if (!current) return;
    if (saving) saveVisuals(current.prototype, current.versions, settings, current.label, current.onView);
    else downloadVisuals(current.versions, settings, current.label);
    close();
  };

  return (
    <Dialog open={!!current} onOpenChange={open => !open && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{saving ? `Save ${current?.label} to cloud` : `Download ${current?.label}`}</DialogTitle>
        </DialogHeader>
        {/* Settings first, then the files they make, then the action: read top to bottom in the order of choosing. */}
        <div className='grid gap-2'>
          <Field label='Type' hint={FILE_TYPES[settings.type].note}>
            <Choice<FileType>
              label='File type'
              value={settings.type}
              options={(Object.keys(FILE_TYPES) as FileType[]).map(type => ({
                value: type,
                label: FILE_TYPES[type].label,
              }))}
              onChange={type => setSettings({ ...settings, type })}
            />
          </Field>
          <Field label='Size'>
            <Checks<Scale>
              label='Size'
              values={settings.scales}
              options={[
                { value: 1, label: '1×' },
                { value: 2, label: '2×' },
              ]}
              onChange={scales => setSettings({ ...settings, scales })}
            />
          </Field>
          <Field label='Theme'>
            <Checks<Theme>
              label='Theme'
              values={settings.themes}
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
              onChange={themes => setSettings({ ...settings, themes })}
            />
          </Field>
        </div>
        {/* One line a file: its name as it lands on disk and its pixel size. The format is named only when a version has
            several, and replacing is said once, in the footer. */}
        <ul
          aria-label='Files'
          className='-mx-1 max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border'
        >
          {files.map(file => (
            <li key={file.name} className='flex items-baseline gap-3 px-3 py-1.5'>
              <span className='min-w-0 flex-1 truncate font-mono text-xs text-foreground'>{file.name}</span>
              <span className='shrink-0 text-xs text-muted-foreground tabular-nums'>
                {file.version.formats.length > 1 && `${FORMATS[file.format].label} · `}
                {file.width}×{file.height}
              </span>
            </li>
          ))}
          {!files.length && <li className='px-3 py-4 text-sm text-muted-foreground'>Nothing to export.</li>}
        </ul>
        <DialogFooter className='sm:items-center'>
          {replacing > 0 && (
            <span className='text-xs text-muted-foreground sm:mr-auto'>
              {replacing === files.length
                ? replacing === 1
                  ? 'Replaces the saved file'
                  : `Replaces ${replacing} saved files`
                : `${replacing} of ${files.length} replace saved files`}
            </span>
          )}
          <Button variant='outline' onClick={close}>
            Cancel
          </Button>
          <Button disabled={!files.length} onClick={run}>
            <HugeiconsIcon icon={saving ? CloudUploadIcon : Download01Icon} data-icon='inline-start' />
            {saving ? `Save ${count}` : `Download ${count}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
