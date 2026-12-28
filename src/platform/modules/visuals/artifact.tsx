// A visual as one of a prototype's artifacts (ModuleApp.folderArtifact): the page it opens in, what its card on the
// prototype's Overview shows, what can be done with several at once, and how a new one is made. The prototype's navigation,
// Overview and permissions are the platform's.
import { useNavigate } from '@tanstack/react-router';
import { HugeiconsIcon } from '@hugeicons/react';
import { CloudIcon, CloudUploadIcon, Download01Icon, Image02Icon } from '@hugeicons/core-free-icons';
import { canChangePrototype, useManifest, useMe, type Prototype } from '#studio/data';
import type { PlacedFolderArtifact } from '#studio/module';
import type { FolderArtifactProps, ModuleApp, PrototypePage } from '#studio/ui';
import { Button } from '#studio/components';
import { canExport, canSave } from './exporting.ts';
import { ExportDialog, requestExport } from './ExportDialog.tsx';
import { NewVisualDialog } from './NewVisualDialog.tsx';
import { SavedMark, VisualMenu } from './VisualMenu.tsx';
import { EXPORTS_PAGE, exportsLink, SavedExports } from './SavedExports.tsx';
import { Cover, data, leadOf, visualName, visualsOf } from './shared.tsx';
import { VisualPage } from './VisualPage.tsx';

// What the module's index has of a prototype (VisualPrototype), and its visuals by their folders.
function usePrototype(proto: Prototype) {
  const index = data(useManifest());
  const prototype = index?.prototypes.find(p => p.studioId === proto.studioId);
  const visuals = index && prototype ? visualsOf(index, prototype) : [];
  return {
    prototype,
    visuals,
    visualAt: (folder: PlacedFolderArtifact) => visuals.find(v => v.folder === folder.path),
  };
}

function VisualCover({ proto, folder }: FolderArtifactProps) {
  const visual = usePrototype(proto).visualAt(folder);
  const item = proto.artifacts.find(a => a.studioId === folder.lead);
  return <Cover visual={visual} origin={item && { proto, item }} />;
}

function VisualCardMenu({ proto, folder }: FolderArtifactProps) {
  const { prototype, visualAt } = usePrototype(proto);
  const visual = visualAt(folder);
  if (!prototype || !visual) return null;
  return (
    <>
      <VisualMenu visual={visual} proto={proto} prototype={prototype} from={visual.id} />
      {canExport() && <ExportDialog from={visual.id} />}
    </>
  );
}

function VisualMark({ proto, folder }: FolderArtifactProps) {
  const { prototype, visualAt } = usePrototype(proto);
  const visual = visualAt(folder);
  return prototype && visual ? <SavedMark prototype={prototype} visual={visual} /> : null;
}

// Exports what's selected, each at the version its card shows: where the files go is the action, and the Export dialog it
// opens lists the files and what they're drawn at.
function ExportSelected({ proto, folders }: { proto: Prototype; folders: readonly PlacedFolderArtifact[] }) {
  const { prototype, visualAt } = usePrototype(proto);
  const me = useMe();
  const navigate = useNavigate();
  const chosen = folders.flatMap(folder => visualAt(folder) ?? []);
  if (!prototype || !chosen.length) return null;
  const from = 'selection';
  const choose = (destination: 'download' | 'save') =>
    requestExport({
      from,
      destination,
      prototype,
      versions: chosen.map(visual => leadOf(visual).studioId),
      label: chosen.length === 1 ? visualName(chosen[0]!) : `${chosen.length} visuals`,
      onView: () => void navigate(exportsLink(prototype) as never),
    });
  return (
    <>
      <Button variant='outline' size='sm' onClick={() => choose('download')}>
        <HugeiconsIcon icon={Download01Icon} data-icon='inline-start' />
        Download
      </Button>
      {canSave() && canChangePrototype(proto, me) && (
        <Button size='sm' onClick={() => choose('save')}>
          <HugeiconsIcon icon={CloudUploadIcon} data-icon='inline-start' />
          Save to cloud
        </Button>
      )}
      <ExportDialog from={from} />
    </>
  );
}

export const visualArtifact: NonNullable<ModuleApp['folderArtifact']> = {
  icon: Image02Icon,
  Page: VisualPage,
  create: { label: 'New visual', Dialog: NewVisualDialog },
  Cover: VisualCover,
  Menu: VisualCardMenu,
  Mark: VisualMark,
  Selection: canExport() ? ExportSelected : undefined,
};

// Exports: the files saved to the cloud from a prototype's visuals (SavedExports.tsx), in a running studio, once it has
// visuals to export.
export const exportsPage: PrototypePage = {
  id: EXPORTS_PAGE,
  label: 'Exports',
  icon: CloudIcon,
  shown: ({ proto, manifest }) => {
    const prototype = data(manifest)?.prototypes.find(p => p.studioId === proto.studioId);
    return import.meta.env.DEV && Boolean(prototype && (prototype.saved.length > 0 || canSave()));
  },
  Page: ({ proto }) => {
    const { prototype, visuals } = usePrototype(proto);
    return prototype ? <SavedExports prototype={prototype} visuals={visuals} proto={proto} /> : null;
  },
};
