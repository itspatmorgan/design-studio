// The "…" on a prototype or section item's card: the same actions as its menu in the navigation
// (usePrototypeActions.ts), in the shared ActionMenu. Only what you may do is offered: everyone can copy the link, and
// the owner (or the section item's maintainers) can also change it. Place it beside the card's link, in a wrapper with
// the group class "card-wrap", not inside the link.
import type { PrototypeInfo } from '@/platform/app/data/types';
import { usePrototypeActions } from '@/platform/modules/prototypes/viewer/usePrototypeActions';
import { ActionMenu } from '@/platform/app/items/ActionMenu';

// By default it sits in the card's top right corner; `inline` leaves it where it is drawn, for a row that places it itself.
export default function PrototypeCardMenu({ proto, inline }: { proto: PrototypeInfo; inline?: boolean }) {
  const { groups, dialogs } = usePrototypeActions(proto);
  return (
    <ActionMenu label={`Actions for ${proto.title}`} groups={groups} placement={inline ? 'row' : 'card'}>
      {dialogs}
    </ActionMenu>
  );
}
