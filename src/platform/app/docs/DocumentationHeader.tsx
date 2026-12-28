import { Link, getRouteApi } from '@tanstack/react-router';
import { NavHeader, NavTitle, NavTabs, navTabClass } from '@/platform/app/shell/nav';

import { extensions } from '@/platform/app/extensions';

const rootApi = getRouteApi('__root__');
export default function DocumentationHeader({ reference = false }: { reference?: boolean }) {
  const manifest = rootApi.useLoaderData();
  const manualHref = extensions('landing')
    .find(({ spec }) => spec.id === 'documentation')
    ?.value(manifest);
  return (
    <NavHeader>
      <NavTitle>Documentation</NavTitle>
      <NavTabs label='Documentation sections' wrap>
        {manualHref && (
          <Link
            to={manualHref as never}
            aria-current={!reference ? 'page' : undefined}
            className={navTabClass(!reference)}
          >
            Manual
          </Link>
        )}
        <Link
          to={'/documentation/context/platform.core' as never}
          aria-current={reference ? 'page' : undefined}
          className={navTabClass(reference)}
        >
          Context &amp; Skills
        </Link>
      </NavTabs>
    </NavHeader>
  );
}
