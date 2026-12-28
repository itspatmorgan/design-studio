---
name: article-cover
description: The picture that opens an article, on the site or in a newsletter, and travels with it into a feed. Use it to make an article's cover in Visuals.
metadata:
  label: Article cover
  short: Cover
  group: Writing
  formats: cover, social-portrait
  gives: "A picture with no words, drawn once and laid out at each format: wide for the article and its newsletter, and 4:5 for a post on X and LinkedIn."
  ships: "Exported: WebP for the article on the site, JPEG for the newsletter and the social post."
---

# Article cover

How to make one. [src/platform/modules/visuals/skills/use-visuals/SKILL.md](../use-visuals/SKILL.md) covers the rest: starting the visual, its versions, and export. A design system that has a skill with this one's name takes its place for the prototypes that use that system.

An article cover opens an article. It sets a tone and makes someone stop, and it travels with the article into inboxes and
feeds, so it has to work small and without the headline beside it. The picture with a page's name on it, shown when its
link is shared, is a link preview.

## Compose it

- One idea with a strong silhouette: a shape, a pattern or a scene that reads at a thumbnail's size.
- Use the brand's palette, type and texture from the prototype's design system. Generative or drawn art follows the
  brand's rules for it.
- Keep text out of the art unless the piece is about the words; the page and the share preview carry the headline.
- Draw it once and let it fill each format: `alsoAt` lists the other formats it ships at, and `<Frame
  format={useFormat(visual)}>` lays it out at each. Compose for the widest, then check the tallest (a social post) and
  move what crowds.
- Keep important shapes away from the edges and corners, where apps crop and round.

## Check it

- At every format on the visual's page, and as a thumbnail about 300px wide.
- In light and dark.
- Export as JPEG for newsletters and social posts, which every app accepts; WebP for the website.
