import type { FileTreePolicy } from '#studio/ui';
import { FolderAddIcon } from '@hugeicons/core-free-icons';
import { canChangePrototype } from '@/platform/app/data/files';
import { artifactAvailability } from '@/platform/core/fileTypes';
import { creatableTypes, FILE_TYPES, fileTypeModules } from '@/platform/app/data/fileTypes';
import type { Prototype } from '@/platform/app/data/types';
import { extensions, folderArtifactApp } from '@/platform/app/extensions';

// The folder artifact a row is (ModuleSpec.folderArtifact), with what its module draws it with, while that module is on.
function folderAt(proto: Prototype, path: string) {
  const folder = proto.folders?.find(f => f.path === path);
  const app = folder && folderArtifactApp(folder);
  return folder && app && { folder, app };
}

export const prototypeFileTreePolicy: FileTreePolicy = {
  scope: 'prototype',
  noun: 'artifacts',
  reorder: true,
  canChange: canChangePrototype,
  // A folder that is one artifact is one row, by its own name, which opens the file that stands for it.
  bundleItem: (node, items, { proto }) => {
    const lead = folderAt(proto, node.path)?.folder.lead;
    return lead ? [...items.values()].find(item => item.studioId === lead) : undefined;
  },
  bundleRow: (node, { proto }) => {
    const at = folderAt(proto, node.path);
    return at && { label: at.folder.label, icon: at.app.icon };
  },
  // It holds only its own files: another would show nowhere, hidden under that one row.
  canMoveTo: (_, folder, { proto }) => !folderAt(proto, folder),
  newOptions: (folder, { editable }) => [
    ...creatableTypes
      .filter(
        type =>
          artifactAvailability(FILE_TYPES[type.id], {
            local: import.meta.env.DEV,
            editable,
            present: false,
            renderer: Boolean(fileTypeModules[type.id]),
            scope: 'prototype',
          }).create.available,
      )
      .map(type => ({ target: type.id, label: `New ${type.label.toLowerCase()}`, icon: type.icon })),
    // The modules' folder artifacts, made at the top of the prototype with their own dialogs.
    ...(folder === ''
      ? extensions('folderArtifact').flatMap(({ spec, value: { icon, create } }) =>
          create ? [{ target: `${spec.id}.folder`, label: create.label, icon, Dialog: create.Dialog }] : [],
        )
      : []),
    { target: 'folder', label: 'New folder', icon: FolderAddIcon },
  ],
};
