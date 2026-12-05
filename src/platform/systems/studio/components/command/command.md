---
title: Command
description: A searchable list of actions. The ⌘K palette is built on it.
---

## When to use

Use it for a menu of actions or pages a person searches by typing.

## On phones

Use CommandDrawer instead of CommandDialog below 640 px (`usePhone`). It is a bottom sheet on Base UI's Drawer with its VirtualKeyboardProvider, so the list scrolls clear of the on-screen keyboard and iOS doesn't move the page to show the field. Inside it, CommandList fills the sheet and scrolls; swipe down or tap outside to close. On a touch screen it opens without focusing the field, and the keyboard comes up when you tap the field. The field's text is 16px on phones, since iOS Safari zooms into smaller fields when they're focused.

## Focus when closing

CommandDialog and CommandDrawer accept the popup's finalFocus option for callers that manage their own opening interaction. Studio’s palette restores only the element focused at opening; if none was focused, it does not pick an older navigation target. Choosing a destination leaves focus handling to the destination page.

Palette opening context is shared separately from its provider so development updates preserve the button connections. Closed dialog surfaces stop receiving pointer events while their exit animation finishes.
