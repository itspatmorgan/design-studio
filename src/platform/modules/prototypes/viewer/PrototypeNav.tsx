// Prototype navigation: everything about the prototype at the top (PrototypeHeader.tsx, or the
// Context / Skills tabs for a system content section), then its files (FileTree.tsx). It is a
// SectionNav (shell/nav/), so it resizes like every section's navigation.
import type { Artifact, Prototype } from '@/platform/app/data/types';
import { isSectionKey } from '@/platform/core/roots';
import { SectionNav } from '@/platform/app/shell/nav';
import PrototypeHeader from '@/platform/modules/prototypes/viewer/PrototypeHeader';
import { FileTree } from '#studio/ui';
import { contributedArtifactActions } from '@/platform/app/extensions';
import { prototypeFileTreePolicy } from './fileTreePolicy';
import { PrototypePages } from './PrototypePages';

// Its files' menus also carry what other modules add to them (ModuleApp.artifactActions).
const base = { ...prototypeFileTreePolicy, artifactActions: contributedArtifactActions };
// A prototype's own pages come first: Overview, then what modules add. A section's item has only its files.
const policy = { ...base, Above: PrototypePages };

export default function PrototypeNav({ proto, current }: { proto: Prototype; current: Artifact | undefined }) {
  return (
    <SectionNav label='Prototype navigation'>
      <PrototypeHeader proto={proto} />
      <FileTree policy={isSectionKey(proto.contributorKey) ? base : policy} proto={proto} current={current} />
    </SectionNav>
  );
}
