// What a visual's card on its prototype's Overview adds (artifact.tsx): its "…" menu, and a mark once it's saved to the cloud.
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Alert02Icon,
  CloudIcon,
  CloudUploadIcon,
  Download01Icon,
  Folder01Icon,
  Link01Icon,
  Rocket01Icon,
} from '@hugeicons/core-free-icons';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { canChangePrototype, revealInFinder, useManifest, useMe, type Prototype } from '#studio/data';
import { cn } from '#studio/runtime';
import { ActionMenu, useFeatureAction } from '#studio/ui';
import { toast, Tooltip, TooltipContent, TooltipTrigger } from '#studio/components';
import { data, leadOf, putToUsePrompt, versionHref, versionName, visualName } from './shared.tsx';
import { typesFor, type Visual, type VisualPrototype } from './visuals.ts';
import { canExport, canSave } from './exporting.ts';
import { requestExport } from './ExportDialog.tsx';
import { exportsLink } from './SavedExports.tsx';

// Whether the version a card shows is saved to the cloud: a quiet cloud, named on hover, at the line's end. Words only
// when it asks for something: once its version has changed since it was saved.
export function SavedMark({ prototype, visual }: { prototype: VisualPrototype; visual: Visual }) {
  const lead = leadOf(visual);
  const saved = prototype.saved.filter(entry => entry.version === lead.studioId);
  if (!saved.length) return null;
  const changed = saved.some(entry => entry.changed);
  const label = changed
    ? `${versionName(lead)} changed since it was saved to the cloud`
    : `${versionName(lead)} saved to the cloud`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            role='img'
            aria-label={label}
            className={cn('ml-auto inline-flex shrink-0 items-center gap-1', changed && 'text-foreground')}
          />
        }
      >
        <HugeiconsIcon icon={changed ? Alert02Icon : CloudIcon} size={12} aria-hidden />
        {changed && 'Changed since saved'}
      </TooltipTrigger>
      <TooltipContent side='top'>{label}</TooltipContent>
    </Tooltip>
  );
}

// The "…" on a visual's card: reaching it, as the prototype's menu does (reveal its folder in Finder, download it or save it
// to the prototype at the version its card shows, copy a link to it). Renaming, moving and deleting a visual are its
// folder's, in the navigation.
export function VisualMenu({
  visual,
  proto,
  prototype,
  from,
}: {
  visual: Visual;
  proto: Prototype;
  prototype: VisualPrototype;
  /** The Export dialog that answers it (ExportDialog). */
  from?: string;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const lead = leadOf(visual);
  const label = `${visualName(visual)} ${versionName(lead)}`;
  const local = import.meta.env.DEV;
  const me = useMe();
  const manifest = useManifest();
  const feature = useFeatureAction({ prototype: proto.studioId, artifact: lead.studioId });
  const copy = (text: string, title: string) =>
    void navigator.clipboard.writeText(text).then(() => toast.add({ title }));
  // Exporting first, in two plain verbs: the card shows which version they export, and the Export dialog each opens what
  // it's drawn at.
  const exportLead = (destination: 'download' | 'save') =>
    requestExport({
      from,
      destination,
      prototype,
      versions: [lead.studioId],
      label,
      onView: () => void navigate(exportsLink(prototype) as never),
    });
  const groups = [
    [
      canExport() && { label: 'Download', icon: Download01Icon, onSelect: () => exportLead('download') },
      canSave() &&
        canChangePrototype(proto, me) && {
          label: 'Save to cloud',
          icon: CloudUploadIcon,
          onSelect: () => exportLead('save'),
        },
      // Its saved files, on the Exports page's table, narrowed to this visual.
      import.meta.env.DEV &&
        prototype.saved.some(entry => entry.visual === visual.id) && {
          label: 'Show saved files',
          icon: CloudIcon,
          onSelect: () => void navigate(exportsLink(prototype, visual) as never),
        },
    ],
    [
      local && { label: 'Reveal in Finder', icon: Folder01Icon, onSelect: () => revealInFinder(proto, visual.folder) },
      {
        label: 'Copy link',
        icon: Link01Icon,
        onSelect: () =>
          copy(
            new URL(router.buildLocation({ to: versionHref(visual) as never }).href, location.origin).href,
            'Link copied',
          ),
      },
    ],
    // A pick that isn't in use yet: the job that puts it there, for your agent (putToUsePrompt, as on the visual's page).
    [
      local &&
        canChangePrototype(proto, me) &&
        visual.selected &&
        visual.live?.studioId !== visual.selected.studioId && {
          label: `Put ${versionName(visual.selected)} to use`,
          icon: Rocket01Icon,
          onSelect: () =>
            copy(
              putToUsePrompt(
                prototype,
                visual,
                visual.selected!,
                typesFor(data(manifest)?.types ?? [], proto.system).find(t => t.id === visual.type),
              ),
              `Prompt copied. Your agent puts ${versionName(visual.selected!)} to use.`,
            ),
        },
    ],
    // Home's board plays a visual's pick, so only a picked visual can be featured.
    [visual.selected && feature],
  ];
  return <ActionMenu label={`Actions for ${visualName(visual)}`} groups={groups} placement='card' />;
}
