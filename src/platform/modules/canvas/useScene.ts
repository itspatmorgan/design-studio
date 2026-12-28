// A canvas's file as a scene to show and not edit, kept current as the file changes.
import { useManifest } from '@/platform/app/data/useManifest';
import { fitToPages } from './embeds';
import { useEffect, useMemo, useState } from 'react';
import { restoreElements } from '@excalidraw/excalidraw';
import { readSource } from '@/platform/app/data/files';
import type { Artifact, Prototype } from '@/platform/app/data/types';
import { rootOf } from '@/platform/core/roots';
import { canvasFiles } from './loader';
import { parseCanvas } from './format';

export function useScene(proto: Prototype, item: Artifact) {
  const [text, setText] = useState<string>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    let revision = 0;
    setText(undefined);
    setError(false);
    const load = async () => {
      const request = ++revision;
      try {
        const content = import.meta.env.DEV
          ? (await readSource(proto, item.path)).content
          : await canvasFiles[`/${rootOf(proto.contributorKey, proto.id)}/${item.path}`]?.();
        if (active && request === revision) {
          setText(content);
          setError(content === undefined);
        }
      } catch {
        if (active && request === revision) setError(true);
      }
    };
    const changed = (file: { contributor: string; prototype: string; path: string }) => {
      if (file.contributor === proto.contributorKey && file.prototype === proto.id && file.path === item.path)
        void load();
    };
    void load();
    import.meta.hot?.on('studio:file', changed);
    return () => {
      active = false;
      import.meta.hot?.off('studio:file', changed);
    };
  }, [proto.contributorKey, proto.id, item.path]);
  const manifest = useManifest();
  const scene = useMemo(() => {
    if (text === undefined) return null;
    try {
      const parsed = parseCanvas(text);
      return {
        elements: fitToPages(
          restoreElements(parsed.elements as never, null, { refreshDimensions: true }),
          manifest.pages,
        ),
        background: parsed.background,
      };
    } catch {
      return null;
    }
  }, [text, manifest]);
  return { scene, error: error || (text !== undefined && !scene) };
}
