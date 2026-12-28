---
title: Media
description: Keep video and other large files out of Git.
order: 4.6
module: media
toc: true
---

## What is it for?

Git keeps every version of every file forever, so video and large images soon make a studio slow to download. Media keeps those files in storage your team owns. They still sit in your prototype's folder and work as usual, on your computer, for your teammates and on the published site.

## Add a large file

Put it in a folder named `hosted-media` inside the prototype, or ask your agent to. While Studio runs, the file uploads by itself, and teammates get it the next time they start Studio. Images you drop on a canvas go there too.

Media also keeps the pictures that cards and canvases show. Each is taken once and shared, so a teammate opens the studio with every picture already there.

Delete the file to take it out of the project. Its stored copy goes a few weeks later, once no recent version of your work uses it. If something was shared by mistake and has to go now, ask your agent to purge it.

## Who can see the files?

The people who can open your repository on GitHub, with nothing new to sign in to. A file that a published prototype uses is as public as the site. If your site needs a sign-in, a video in it can still be played by someone who has the video's own address.

## Set it up

One person sets it up once, by asking the agent to set up Media. The files go in your own Cloudflare account, and a free one is enough. The agent does the work and hands you a link for each thing only you can do: signing in, and on a new account turning on storage, which is free up to 10 GB and asks for a payment method.

To keep files somewhere other than Cloudflare, ask your agent to set Media up with another host.
