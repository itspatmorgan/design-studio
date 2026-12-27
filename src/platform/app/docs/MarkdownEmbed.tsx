// The top of a document, small enough to see its shape: its title and first lines at a readable column's width, scaled into
// the box. It's a picture of the words, so what a document embeds is a quiet block of the same size, not a live view.
import { useEffect, useState, type ReactNode } from 'react';
import { MDXProvider } from '@mdx-js/react';
import type { EmbedProps } from '@/platform/app/data/fileTypeModule';
import type { createLoader } from '@/platform/app/data/createLoader';
import type { MarkdownModule } from './markdownFileModule';
import { Prose } from './Prose';

/** The width the page is laid out at, its margins included. */
const PAGE = 560;
// A card is itself a link, so the document's own links are only drawn.
const Linked = ({ children }: { children?: ReactNode }) => (
  <span className='font-medium text-foreground underline'>{children}</span>
);
const Embedded = () => <div className='my-6 h-64 rounded-lg bg-muted' />;

export function MarkdownEmbed({
  documents,
  proto,
  item,
  width,
  height,
}: EmbedProps & { documents: ReturnType<typeof createLoader<MarkdownModule>> }) {
  const [document, setDocument] = useState<MarkdownModule>();
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    let active = true;
    const file = { contributor: proto.contributorKey, prototype: proto.id, path: item.path };
    documents
      .load(file, { inManifest: true })
      .then(loaded => active && (loaded ? setDocument(loaded) : setError(new Error('This document is unavailable.'))))
      .catch(error => active && setError(error));
    return () => {
      active = false;
    };
  }, [documents, proto.contributorKey, proto.id, item.path]);
  // The host shows what went wrong (ArtifactHost).
  if (error) throw error;
  if (!document) return null;
  const { default: Component, frontmatter } = document;
  const scale = width / PAGE;
  return (
    <div data-preview-state='ready' className='overflow-hidden bg-background' style={{ width, height }}>
      <div className='origin-top-left px-12 pt-10' style={{ width: PAGE, transform: `scale(${scale})` }}>
        {frontmatter?.title && (
          <p className='mb-6 text-3xl font-semibold tracking-tight text-foreground'>{frontmatter.title}</p>
        )}
        <Prose>
          <MDXProvider components={{ a: Linked, 'prototype-artifact': Embedded, 'mermaid-diagram': Embedded }}>
            <Component />
          </MDXProvider>
        </Prose>
      </div>
    </div>
  );
}
