// A prototype's own pages, above its artifacts in its navigation (FileTreePolicy.Above): Overview, every artifact as a
// card (PrototypeOverview.tsx) and where the prototype opens, then the pages modules add (ModuleApp.prototypePages).
// They're always there and aren't content, so they're never renamed, moved or deleted.
import { Link } from '@tanstack/react-router';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { GridViewIcon } from '@hugeicons/core-free-icons';
import { resourceId } from '@/platform/core/resourceIdentity';
import { prototypeLink } from '@/platform/app/data/manifest';
import { prototypePagesOf } from '@/platform/app/extensions';
import { navLinkClass, navLinkStyle, type FileTreeContext } from '#studio/ui';

const Row = ({ icon, label }: { icon: IconSvgElement; label: string }) => (
  <>
    <HugeiconsIcon icon={icon} size={14} className='shrink-0 text-muted-foreground' />
    <span className='min-w-0 flex-1 truncate'>{label}</span>
  </>
);

export const PrototypePages = ({ proto, manifest }: FileTreeContext) => (
  <>
    {/* Exact: every page and artifact of the prototype is under its address. */}
    <Link
      {...prototypeLink(proto)}
      activeOptions={{ exact: true, includeSearch: false }}
      className={navLinkClass}
      style={navLinkStyle}
    >
      <Row icon={GridViewIcon} label='Overview' />
    </Link>
    {prototypePagesOf(proto, manifest).map(page => (
      <Link
        key={page.id}
        to='/prototypes/$prototype/$page'
        params={{ prototype: resourceId(proto.studioId), page: page.id }}
        className={navLinkClass}
        style={navLinkStyle}
      >
        <Row icon={page.icon} label={page.label} />
      </Link>
    ))}
  </>
);
