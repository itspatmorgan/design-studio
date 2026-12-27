import { createRoute } from '@tanstack/react-router';
import { UserGroupIcon } from '@hugeicons/core-free-icons';
import type { ModuleApp } from '#studio/ui';
import { APP_NAME, CONFIG } from '#studio/data';
import Contributors from './Contributors';

export default {
  icon: UserGroupIcon,
  navLabel: 'Contributors',
  rail: CONFIG.usage === 'team' ? 'bottom' : 'none',
  order: 40,
  localOnly: true,
  routes: root =>
    CONFIG.usage === 'team'
      ? [
          createRoute({
            getParentRoute: () => root,
            path: 'contributors',
            head: () => ({ meta: [{ title: `Contributors — ${APP_NAME}` }] }),
            component: Contributors,
          }),
        ]
      : [],
} satisfies ModuleApp;
