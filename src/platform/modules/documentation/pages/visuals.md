---
title: Visuals
description: Make images for your site, posts and articles from your design system, compare versions and export them.
order: 4.7
module: visuals
toc: true
---

## What is a visual?

A **visual** is an image your agent draws in code at an exact size, such as a link preview or an article's cover. It uses your design system's real components, so it stays in step with your product and stays sharp at any size.

Visuals live in the prototype they're for, beside its views, documents and canvases. A site's link previews are in the site's prototype, and its owner and the Admins make and change them.

To make one:

1. In a prototype's navigation, choose **New visual** from the "+" beside **Artifacts**.
2. Give it a name and a format, and a visual type if one fits.
3. Ask your agent to draw it.

Visuals is on in a new studio. An Admin can turn it off in **Studio settings**.

## Review versions

A visual is a folder of **versions**. Its page shows one on a stage, with the rest in a panel below, newest first. Use the keys while you review:

- **P** picks the version on stage. A visual has one pick, so picking another puts the old one back in the running.
- **X** rejects it, and **U** puts it back in the running.
- **← and →** step to a newer or older version.
- **C** compares the version on stage with another, side by side. **Esc** stops.
- **D** writes a direction: what the next version should change from this one. **Copy prompt** (⌘↵) saves it and copies a prompt for your agent to make that version.

To refine a version instead of starting another, point at part of it with your agent's element selector or annotations. A pick or a rejected version is settled, so your agent starts a new version for a change to one.

Picks, rejections and directions save into each version's own file, so your agent sees them too. The prototype's **Overview** shows every visual at its pick, so you can judge the set together.

To review a version beside other work, right-click it and choose **Add to canvas**.

## Put one to use

Picking a version never changes your site or product by itself. When you want it there, choose **Put to use** on its page, or in its menu on Overview. That copies a prompt for your agent to do the work.

A globe then marks the version that's live, and the visual's page says where. It can be older than your pick while you explore, so you can always see what's public beside what you're working on.

## Export

On a prototype's Overview, select the visuals you want with the checkbox on a card, or ⌘A for all. Then choose:

- **Download**, for one file or a zip of several. Nothing is kept in the studio.
- **Save to cloud**, to keep the files with the prototype for everyone with access to the repository. This needs [Media](/documentation/manual/media).

A visual's menu, a version's right-click menu and the buttons on a visual's page offer the same.

Choose the file type, sizes and themes, and the dialog lists every file before anything is drawn. **WebP** is the smallest, **JPEG** opens anywhere, and **PNG** is lossless but larger. **2×** has twice the pixels, for sharp screens. Files are compressed for the web, with no metadata kept.

Saved files are on the prototype's **Exports** page, under Overview, to download or remove. One whose version has been redrawn since says **Changed since**. Open its version from the file's menu and save it again to bring it up to date.

Exporting works in the studio on your computer, not on the published site. It draws with Chrome. If you don't have it, run `pnpm studio covers --browser` to get a small browser.

## Visual types

A **visual type** is a kind of visual you make again and again, such as a project card or a link preview. It sets the formats a visual can take, says what you get and where it goes once you pick it, and tells your agent how to make a good one. Choose one in **New visual** to see what you get.

Visuals comes with six. You can add your own, or change how one of these is made, in your design system. Each type is a skill there, and prototypes that use the system follow it. Tell your agent:

> Make our event banner a visual type. Base it on the versions we picked.

A visual doesn't need a type. A one-off image or a new idea can have none, and take any format. One visual can also come in several formats, such as an article's cover as a wide picture and as a social post. Ask your agent to add one, then switch between them beside its size, or press **F**.
