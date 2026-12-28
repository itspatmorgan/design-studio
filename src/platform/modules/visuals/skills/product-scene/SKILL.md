---
name: product-scene
description: One point about a product, made by showing the real product as it plays on the page. Use it to make a product scene, such as a product page's or a case study's, in Visuals.
metadata:
  label: Product scene
  short: Scene
  group: Website
  formats: scene
  gives: "One scene at 1120×720, built from the product's real components, that sits beside the words making the same point. If it moves, it plays once through the point and holds on the result."
  ships: "Into the design system as a component, which the page draws in place of the one it had."
---

# Product scene

How to make one. [src/platform/modules/visuals/skills/use-visuals/SKILL.md](../use-visuals/SKILL.md) covers the rest: starting the visual, its versions, and export. A design system that has a skill with this one's name takes its place for the prototypes that use that system.

A product scene makes one point of a page by showing the product doing it: a decision, a before and after, the moment
a feature earns its place. It sits beside the words that make the same point, so it shows rather than repeats.

## Compose it

- Start from the point, in one sentence, and show only what proves it. Everything else on screen is quieter or gone.
- Use the product's real interface and the prototype's design system, recreated as components rather than pasted as a
  screenshot, so it stays sharp at every size and can move. Draw a diagram only when the point isn't something on screen.
- Draw it in `<Stage>` for the page, centred with a margin; a scene larger than the stage is scaled down whole, never
  cropped.
- If it plays, it plays once through the point and holds on the result. Declare that moment as `still`.
- Lead the eye to one thing at a time, and make it the thing the caption names:
  - A click has a large pointer that travels in, rests, then leaves a ring where it presses. Give it about a second to arrive
    and 0.7 to press, and keep whatever it clicks (an open menu, say) on screen until the ring has been seen.
  - Point beside a label, not on it, so the words being clicked can be read.
  - Never dim or mark up the product to point at something. The pointer rests by what's being read, as a reader's would.
  - Hold the page still while something is being pressed or read.
- It behaves as the real product does. A page is all there when it opens, and changes only where someone acts on it. It scrolls
  inside its window, under a bar that stays put, with the pointer over it.
- One that builds up as it plays, such as a diagram, declares the moment it's complete (`still`, in seconds), so its thumbnail
  and exports show the finished drawing.

## Check it

- Read the words beside it, then watch it: the scene proves the point without them.
- At a glance, and at a phone's size: you can say where to look at every step, and see every click.
- In light and dark, and with reduced motion (it shows its still moment).
- Every word and number in it is the product's own.
