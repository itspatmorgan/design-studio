---
name: use-visuals
description: Make a visual (a view drawn at a named format), add a format, or draw a view at a format, when Visuals is enabled.
---

# Use Visuals

Read [src/platform/modules/visuals/README.md](../../README.md) first: the model, what a version declares, formats and visual types.

Before making or changing a visual, read its prototype's documents, if it has any: who it's for, the message, the real
product and words to use. When a session settles something every visual there will need, suggest a document for it
rather than creating one unasked.

## Make a visual

1. **Find its prototype.** A visual goes in the prototype that already holds the work it's for, such as a site's or a
   product's. When there is none, start one with New prototype in the app or `pnpm new "<name>" --system <system>`. Only
   its owner and the Admins change it.
2. **Make its folder.** A visual is one place a picture is used, such as a page's opening or its link preview, and its
   versions are the alternatives for that place. Name the folder for the place, in a few lowercase words with dashes.
   Prefer New visual, under the "+" beside Artifacts, which writes the folder with an empty v01. By hand, create
   `<visual>/v01.tsx`; the dev server gives it its `@studio-id`. The folder holds only versions: shared pieces go in the
   prototype's `_components`. Group visuals in plain folders when there are many, in `meta.json` `order`.
3. **Declare it.** Export `visual = defineVisual({ format, type })` beside the default export. Give it a type only when
   it's one of the kinds this studio makes; leave it out for a one-off, never picking the nearest to fill it in. A
   visual's versions all say the same type.
4. **Follow its type's skill.** That's `skills/<type>/SKILL.md` in the prototype's system (`systemId` in `meta.json`) if
   it has one, otherwise `src/platform/modules/visuals/skills/<type>/SKILL.md`.
5. **Draw it** in `<Frame format={visual.format}>`, or `<Stage>` for something centred with a margin, composed at the
   format's pixel size, with the system's components. Show real product and real words, never stand-ins.
6. **Check it** on its page at `/prototypes/<prototype studio-id>/artifacts/<version studio-id>`, at full size, in light and
   dark, and with reduced motion. Run `pnpm build`.

For the same piece at other sizes, add `alsoAt: ['social-portrait']` with formats its type takes, draw
`<Frame format={useFormat(visual)}>`, and check each from the chips beside its size. When a format needs a different
composition, not just a different shape, make a separate visual.

## Change this version, or start the next

- **Change the version in place** for pointed feedback on one still in the running: size, spacing, crop, words, color, a
  broken part. It stays the same idea, done better.
- **Start the next version** when the feedback is about the next attempt (a `direction`, the prompt the direction sheet
  copies, "try…"), when it's a different idea worth comparing, or when the version is settled. Never change a pick, a live
  or a rejected version in place, except for a fix that leaves the design as it was, such as a typo.
- Say which you did, naming the version (v03, or v04 from v03).

A selected element names the component it came from, which is often the system's. Change the version's own file, the one
whose `@studio-id` is in the page's address. Change the system's component only when the person asks for that, since
everything that uses the system draws it.

To start the next version, copy the one it comes from to the next number in the same folder. Remove its `@studio-id`
line, `status`, `live` and `direction`, then make the change. Earlier versions must keep looking as they did, so when the
change is to something they share, copy that into the prototype's `_components` or the version itself, and change the copy.

The person usually picks, rejects and writes directions on the visual's page. When you're asked to, `status: 'selected'`
goes on one version only: take it off the previous pick.

## Put a pick to use

Only when the person asks. Picking alone changes nothing in use.

- The type's `ships` says where it goes; without a type, the person does.
- **Into the design system:** first make sure the live version draws from its own copy, so it keeps showing what
  shipped. Then put the pick's drawing in the system, and point the pick at the system's component, so both draw the same code.
- **As a file:** export the pick and put it where the site reads it.
- Then move `live: 'example.com/work'` from the old version to the new one.

## Export

Against the running studio:

```sh
node src/platform/modules/visuals/node/export.ts <what…> (--out <folder> | --save)
```

`<what>` is a prototype (`ana/launch`), a visual (`ana/launch/hero`) or a version's studio ID. A prototype or visual gives
the version its card shows: its pick, or its newest that isn't rejected. Options are `--type webp|jpeg|png`, `--scale 1|2|both`,
`--theme light|dark|both`, and `--url` when the studio isn't on port 5173.

`--out` writes the files to a folder and keeps nothing. `--save` keeps them with the prototype for everyone with access to
the repository: it needs Media on, and `pnpm media push` after when no dev server is running. Follow the request for which, or ask.

## Add or change a type or a format

A visual type is for something the team makes again and again: people ask for it by name, and it has one job and a known
place to go. When a third visual of the same kind is being made, suggest a type and write its skill from what worked in the
picks and what the directions kept asking for. Add or remove one only when the person agrees.

A team's types belong to its design system, never in this module, which updates replace. Add
`src/systems/<system>/skills/<type>/SKILL.md` with `label`, `short`, `group` (`Website`, `Writing` or `Social`), `formats`,
`gives` and `ships` in its `metadata`, then say what it's for, `## Compose it` and `## Check it` in short, concrete bullets.
To change one of the module's types, give the system a skill with the same name, and only the metadata that differs.

Formats are part of Design Studio (`lib/formats.ts`). Use the nearest that fits. A new one is a change to the platform: a
real channel with its real pixel size, agreed with the person first.
