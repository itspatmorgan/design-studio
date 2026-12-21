---
title: DialKit
description: Tune a view with live dials and save the values to its code.
order: 4.5
module: dialkit
toc: true
---

## Tune a view

Right-click a view in the prototype's navigation and choose **Add DialKit**. The DialKit panel appears in the corner of the view. Ask your agent in chat for the dials you want, such as card spacing, corner radius, or type size. They appear in the panel as the agent adds them, in a group for each part of the design, such as Card or Buttons.

Drag the dials and the view updates as you go. Each group keeps versions of its tuning under its Save and Copy buttons: **+** starts a new one and the thumbnails switch between them, so you can compare. To start a group over, press its reset button: its dials go back to the values in the code. Tuning lasts until you reload the view. To move the panel, close it to its button and drag that; it opens again from where you leave it.

## Save it to the code

When it looks right, press **Save** in that group. It's dimmed until you've changed something, and shows a check when it's done. The values become the dials' new defaults in the view's code, so they stay after a reload and your agent sees them too.

If the file changed since the view loaded, Save won't overwrite it. Wait for the view to update and press it again. Anything Save can't write, it copies as a prompt instead: paste it to your agent. **Copy**, beside it, does the same for every value in the group.

## Hide or remove it

- **Hide DialKit** in the prototype's menu, or ⌘⇧; (Ctrl+Shift+; on Windows and Linux), hides the panel to see the view on its own. Do it again to show it.
- **Remove DialKit** in the view's menu keeps the design as you tuned it and takes the dials out of the code.
- To turn DialKit off for the whole studio, switch off **DialKit** under Prototype tools in Settings. Views keep the values in their code, and the panel, menu items, and shortcut go away. Nothing in your views is rewritten, so turning it on again brings the dials back. The studio reloads itself after a few seconds.

DialKit is a building tool: published sites and views embedded in documents or canvases never show it.
