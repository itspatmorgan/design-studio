---
name: organize-flow
description: "Lay out a prototype's views as a user flow on a canvas: the steps in order, the choices, and what happens when something goes wrong. Use only when Canvas is enabled."
---

# Organize a flow

Shows how someone gets from a starting point to a goal through a prototype's own views. It's one canvas a team can read without clicking through. For how canvas tools work, read the use-canvas skill ([src/platform/modules/canvas/skills/use-canvas/SKILL.md](../use-canvas/SKILL.md)) first; its rules hold here.

## 1. Agree on one goal

A canvas shows one person reaching one goal, such as "a new customer places an order". Take it from the request. If the request names only the prototype, choose the goal its views serve best and say which you chose. Draw a second goal on a second canvas.

## 2. Walk it before drawing it

Start from the prototype's Overview, which shows everything in it. Then do the steps yourself, in the running studio. Write down each action by the name on the control, where it leads, and what happened. Then try the ways it can go wrong: a refused permission, a bad address, an empty list, a failed save. When a step would reach something real, such as sending a message or spending money, answer it yourself on a local copy, once with a yes and once with a no.

Read the source to find paths you missed, but draw only what happened when you tried it. If a step matters and the prototype doesn't have it, draw it as a dashed rectangle that says so, never as an arrow that looks real.

## 3. Lay it out

- **Main path:** the views left to right, in the order they're met, with their middles on one line. Leave 240 or more between them, so an arrow has room for its label.
- **Views:** place each view itself as an artifact, not a screenshot of it, at one screen for the whole flow. The canvas shows a picture of it that follows its page, and runs it live when someone selects it, so a long flow stays smooth. When pages are long, crop every view to its first screen (a third of the screen's height, such as 300 for 1440 by 900), so the flow stays readable. A view appears once; arrows return to it.
- **One view with many steps:** when a flow happens inside one view that changes, place the live view once, as the first step, and show every later step as a picture. Take the pictures on the same walk, at one size and with only the prototype in them, and keep them in a folder named for the flow (`images/<flow>/`). They don't follow the view, so say in the note that they're pictures and when they were taken.
- **Arrows:** bind each with `from` and `to`, make each stepped (`route: "stepped"`), and label it with the action in the interface's own words ("Continue", not "next step"). Break a long label over two lines, so it stays clear of the next one. When two ways lead to the same view, let them meet at the same side of it, coming from opposite directions, with each label on its own stretch.
- **Choices:** a diamond with a short question, only where the path really splits. Label each way out with its answer.
- **Branches:** below the step they leave from, each in a section titled with what sends someone there. Place each one straight below the step it leaves, so its arrow drops down and its way back turns once. Set them so no arrow crosses a view, a section title or another arrow. A short title at the section's left leaves room for an arrow to come in.
- **Outside the prototype:** a rectangle for a step that happens somewhere else, or a picture of it when seeing it helps. Place the picture with the `image` type, from the prototype's `images/` folder, or `hosted-media/` when Media is set up.
- **When it fails:** red, only for a real failure. A choice, an empty state or a way back isn't one.

Add a title that states the goal, one line under it on what the flow covers, and a short note at the end: what you saw work and when, what you assumed, and what you left out.

## 4. Check it

Run `describe` and confirm every arrow has both ends attached. Then open the canvas and look at the whole of it, and at each part up close: every label readable, no arrow over a view, nothing overlapping. Fix what you see and look again.

Report the canvas link, the goal it shows, and anything the walk turned up that looks like a problem in the prototype itself.
