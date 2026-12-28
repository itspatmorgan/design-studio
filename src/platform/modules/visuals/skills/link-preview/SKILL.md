---
name: link-preview
description: "The picture a page shows wherever its link is shared: in a message, a feed or a search. Use it to make a page's link preview (its share card, or OG image) in Visuals."
metadata:
  label: Link preview
  short: Preview
  group: Website
  formats: link-preview, repository-preview
  gives: "One 1200×630 picture for the link's preview, made to read small in a message or a feed, usually the page's name and line beside a picture of what it's about. Exported as JPEG, which every app accepts."
  ships: "Exported as a JPEG into the site, where the page's link preview points."
---

# Link preview

How to make one. [src/platform/modules/visuals/skills/use-visuals/SKILL.md](../use-visuals/SKILL.md) covers the rest: starting the visual, its versions, and export. A design system that has a skill with this one's name takes its place for the prototypes that use that system.

A link preview is what someone sees of a page before they open it: the picture under its link in a message, a post or a search
result. It's small, cropped by the app that shows it, and sits among other people's links, so it has one job: say which
page this is and make it worth a tap. A site's pages share one card design, so a prototype usually holds a family of them,
one per page, made from the same component.

## Compose it

- Make one card component for the site in the prototype's `_components` (or the design system), and let each version give
  it its page's words and picture, so the family stays one design and a change reaches every card.
- Say which page it is: the page's own title and one line from it, in the brand's type, large enough to read at about
  500px wide. Words are the page's real ones, never a new slogan.
- Give it one picture of what the page is about, drawn as the page draws it. An article's page can
  use its cover; art with no words suits only a page that is itself a piece of work, such as a prototype.
- It's a still picture wherever it's shown, so show it still here too: hold a drawing that moves on the page at its
  finished moment, with nothing that answers the pointer.
- Keep the words and the mark away from the edges: apps crop and round the corners, and some lay the link's own title
  over the bottom.

## Check it

- At about 500px wide, and at 300px as a thumbnail: the page's name still reads.
- Beside the prototype's other link previews: the same design, a different picture.
- On a light and a dark app background: it's one picture for everyone, so it holds its own edge on both.
- Exported as JPEG, under 300 KB.
