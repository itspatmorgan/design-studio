// Prototype navigation: everything about the prototype at the top (PrototypeHeader.tsx, or the
// Context / Skills tabs for a system content section), then its files (FileTree.tsx). It is a
// SectionNav (shell/nav/), so it resizes like every section's navigation.
import { Link } from '@tanstack/react-router';
import { HugeiconsIcon } from '@hugeicons/react';
import { GridViewIcon } from '@hugeicons/core-free-icons';
import { prototypeLink } from '@/platform/app/data/manifest';
import type { Artifact, Prototype } from '@/platform/app/data/types';
import { isSectionKey } from '@/platform/core/roots';
import { SectionNav } from '@/platform/app/shell/nav';
import PrototypeHeader from '@/platform/modules/prototypes/viewer/PrototypeHeader';
import { FileTree, navLinkClass, navLinkStyle } from '#studio/ui';
import { contributedArtifactActions } from '@/platform/app/extensions';
import { prototypeFileTreePolicy } from './fileTreePolicy';

// Its files' menus also carry what other modules add to them (ModuleApp.artifactActions).
const policy = { ...prototypeFileTreePolicy, artifactActions: contributedArtifactActions };

// Where a prototype opens (PrototypeOverview.tsx), above its artifacts. It's always there and isn't content, so it's never
// renamed, moved or deleted. Exact, since every artifact is under the prototype's address.
const OverviewLink = ({ proto }: { proto: Prototype }) => (
  <Link
    {...prototypeLink(proto)}
    activeOptions={{ exact: true, includeSearch: false }}
    className={navLinkClass}
    style={navLinkStyle}
  >
    <HugeiconsIcon icon={GridViewIcon} size={14} className='shrink-0 text-muted-foreground' />
    <span className='min-w-0 flex-1 truncate'>Overview</span>
  </Link>
);

export default function PrototypeNav({ proto, current }: { proto: Prototype; current: Artifact | undefined }) {
  return (
    <SectionNav label='Prototype navigation'>
      <PrototypeHeader proto={proto} />
      {!isSectionKey(proto.contributorKey) && (
        <div className='shrink-0 px-2 pt-3'>
          <OverviewLink proto={proto} />
        </div>
      )}
      <FileTree policy={policy} proto={proto} current={current} />
    </SectionNav>
  );
}
