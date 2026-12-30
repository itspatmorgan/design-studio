// What the Visuals pages share: the manifest's index, each visual's live origin, and the live preview itself.
import { useEffect, useState } from 'react';
import type { IconSvgElement } from '@hugeicons/react';
import { Image02Icon } from '@hugeicons/core-free-icons';
import { CoverPicture, LivePreview, useCoverPicture, useNear, useSize } from '#studio/ui';
import { artifactLabel, artifactLink, contribution, type ArtifactContext, type Manifest } from '#studio/data';
import { FORMATS, type FormatId } from './lib/formats.ts';
import { leadOf } from './exportPlan.ts';
import { prototypeDir } from './places.ts';
import { fileOfVersion } from './words.ts';
import type { VisualType, Visual, VisualPrototype, VisualVersion, VisualsContribution } from './visuals.ts';

export const data = (manifest: Manifest) => contribution<VisualsContribution>(manifest, 'visuals');
// The version that stands for a visual: its selected one, or while none is, its newest that isn't rejected (shared with the export plan).
export { leadOf };
export const sizeOf = (visual: Visual, version: VisualVersion = leadOf(visual)) => FORMATS[version.format];
// A version's address, by permanent identity, as any artifact's is, so renaming or moving it never breaks a link. A link to a
// visual is a link to its current pick (its lead version), as its navigation row opens.
export const versionHref = (visual: Visual, version: VisualVersion = leadOf(visual)) =>
  `/prototypes/${visual.prototypeStudioId}/artifacts/${version.studioId}`;
// A visual's name: its folder's, as the navigation names any folder ("launch-post" is "Launch Post").
export const visualName = (visual: Pick<Visual, 'folder'>) => artifactLabel(visual.folder);
// A version's name: v01 for launch-post/v01.tsx.
export const versionName = fileOfVersion;
// The prompt that asks an agent for a visual's next version, made from `from` with its direction. The Overview's Next up
// and the versions panel's direction sheet copy the same words.
export function nextPrompt(
  prototype: VisualPrototype,
  visual: Visual,
  from: VisualVersion,
  direction = from.direction ?? '',
) {
  const next = nextName(visual);
  const text = direction.trim();
  return `Make ${next} of "${visualName(visual)}", a visual in the prototype ${prototype.title} (${prototypeDir(visual.prototype)}/${visual.folder}/), from ${versionName(from)}${
    text ? `: ${text}` : '.'
  } Read the prototype's documents first, if it has any.${
    visual.live
      ? ` ${versionName(visual.live)} is live on ${visual.live.live}: keep it drawing what shipped, and don't put the new version to use until I say so (the use-visuals skill).`
      : ''
  }`;
}

// The prompt that puts a version to use (the use-visuals skill, Put a pick to use): the agent moves its drawing to where its visual type ships
// (the design system, or an export into the site), keeps the outgoing live version drawing what shipped, and moves `live`
// to it. Put to use on the visual's page and its card on Overview copy the same words.
export function putToUsePrompt(
  prototype: VisualPrototype,
  visual: Visual,
  version: VisualVersion,
  visualType: VisualType | undefined,
) {
  const name = versionName(version);
  const was = visual.live && visual.live.studioId !== version.studioId ? visual.live : null;
  const where = was?.live ?? version.live;
  return [
    `Put ${name} of "${visualName(visual)}" (${prototypeDir(visual.prototype)}/${version.path}), a visual in the prototype ${prototype.title}, to use, following Put a pick to use in the use-visuals skill.`,
    visualType && `It's a ${visualType.label.toLowerCase()}, which ships: ${visualType.ships}`,
    was
      ? `${versionName(was)} is live on ${where} now: first make sure it keeps drawing what shipped, then put ${name}'s drawing where it ships, in place of ${versionName(was)}'s, so the site shows it and ${name} draws from there too, and move \`live: '${where}'\` from ${versionName(was)} to ${name}.`
      : `No version is live yet: put ${name}'s drawing where it ${visualType ? 'ships' : 'belongs (ask me where, if nothing says)'}, and give ${name} \`live\` naming where it's in use, such as 'example.com/work'.`,
    `Then check ${where ?? 'the page it ships to'} in light and dark, and at phone width.`,
  ]
    .filter(Boolean)
    .join(' ');
}

// The next version's name: one past the highest, so a visual whose early versions moved elsewhere never reuses a name.
export const nextName = (visual: Visual) =>
  `v${String(Math.max(0, ...visual.versions.map(v => Number(/v(\d+)\.tsx$/.exec(v.path)?.[1] ?? 0))) + 1).padStart(2, '0')}`;

// A prototype's visuals, in its order.
export const visualsOf = (index: VisualsContribution, prototype: VisualPrototype) =>
  prototype.visuals.flatMap(id => index.visuals.filter(v => v.id === id));

// A visual drawn live: one version (its lead by default) laid out at its format's width and scaled to the box.
export function Live({
  visual,
  version = leadOf(visual),
  origin,
  width,
  height,
  interactive,
  still = false,
  icon,
  at = version.format,
}: {
  visual: Visual;
  version?: VisualVersion;
  origin?: ArtifactContext;
  width: number;
  height: number;
  interactive?: boolean;
  // It isn't being watched, so it costs nothing: its picture shows, and nothing of it runs or downloads. One with no picture
  // yet is drawn, and its motion held a moment after (the view module's still embeds).
  still?: boolean;
  /** What stands in for it while there's no picture and nothing drawn. */
  icon?: IconSvgElement;
  /** The format to draw it at: its first, or one of its others, which the view reads from `?format=` (useFormat). */
  at?: FormatId;
}) {
  // A moving visual plays to its declared still moment before it is held, so it stops on the frame that tells its story
  // rather than partway through its entrance. One without a still moment is held as soon as it settles.
  const settle = origin && width ? (version.still ?? 0) : 0;
  const [reached, setReached] = useState(false);
  useEffect(() => {
    if (!settle || reached) return;
    const timer = setTimeout(() => setReached(true), settle * 1000);
    return () => clearTimeout(timer);
  }, [settle, reached]);
  // Its picture is of it at its first format (build.ts `covers`).
  const pictured = at === version.format ? version.studioId : undefined;
  const picture = useCoverPicture(pictured);
  return (
    <LivePreview
      origin={origin}
      picture={pictured}
      pictureOnly={still && Boolean(picture)}
      viewport={FORMATS[at].width}
      search={at === version.format ? undefined : `?format=${at}`}
      label={`${visualName(visual)}, ${versionName(version)}`}
      width={width}
      height={height}
      icon={icon}
      interactive={interactive}
      still={still && (!settle || reached)}
    />
  );
}

// A visual on its card (CollectionCard's `cover`): whole, on a mat in a frame of one shape for every visual, so a grid of
// them reads as one set. A picture of it when one has been taken of it as it is now (build.ts `covers`); otherwise drawn
// live, only near the screen, playing while the pointer is on its card.
export function Cover({
  visual,
  origin,
  aspect = 16 / 10,
}: {
  visual?: Visual;
  origin?: ArtifactContext;
  aspect?: number;
}) {
  const [box, { width }] = useSize<HTMLDivElement>();
  const near = useNear(box, { release: true });
  const [playing, setPlaying] = useState(false);
  const picture = useCoverPicture(visual && leadOf(visual).studioId);
  const height = width / aspect;
  const size = visual ? sizeOf(visual) : null;
  const mat = Math.round(width * 0.06);
  const scale = size ? Math.min((width - mat * 2) / size.width, (height - mat * 2) / size.height) : 0;
  const w = size ? size.width * scale : 0;
  const h = size ? size.height * scale : 0;
  return (
    <div
      ref={box}
      onPointerEnter={() => setPlaying(true)}
      onPointerLeave={() => setPlaying(false)}
      className='flex items-center justify-center overflow-hidden'
      style={{ aspectRatio: aspect }}
    >
      {visual && width > 0 && (
        <div
          className='shrink-0 overflow-hidden rounded-sm bg-muted shadow-sm ring-1 ring-foreground/[0.06]'
          style={{ width: w, height: h }}
        >
          {picture ? (
            <CoverPicture coverKey={picture} className='h-full w-full' />
          ) : (
            near && <Live visual={visual} origin={origin} width={w} height={h} still={!playing} icon={Image02Icon} />
          )}
        </div>
      )}
    </div>
  );
}

// A version's status as a glyph that reads without color: in the running ○, picked ● with a check, rejected ⊘.
// The same marks wherever versions are listed: the versions panel and its folded line.
export function StatusGlyph({
  status,
  size = 12,
  className,
}: {
  status: VisualVersion['status'];
  size?: number;
  className?: string;
}) {
  const r = 5.25;
  return (
    <svg width={size} height={size} viewBox='0 0 12 12' aria-hidden className={className}>
      {status === 'selected' ? (
        <>
          <circle cx='6' cy='6' r='6' className='fill-info-foreground' />
          <path
            d='M3.6 6.2 5.2 7.8 8.4 4.4'
            fill='none'
            strokeWidth='1.4'
            strokeLinecap='round'
            strokeLinejoin='round'
            className='stroke-background'
          />
        </>
      ) : (
        <>
          <circle cx='6' cy='6' r={r} fill='none' strokeWidth='1.5' className='stroke-muted-foreground/60' />
          {status === 'rejected' && (
            <path d='M2.6 9.4 9.4 2.6' strokeWidth='1.5' className='stroke-muted-foreground/60' />
          )}
        </>
      )}
    </svg>
  );
}

/** The page of a visual type's skill, the instructions an agent follows to make one, among its owner's Context & Skills. */
export function skillLink(manifest: Manifest | null | undefined, { id, system }: VisualType) {
  const skills = manifest?.systemContent.find(entry => entry.id === `${system ?? 'module.visuals'}:skills`);
  const skill = skills?.artifacts.find(a => a.path === `${id}/SKILL.md`);
  return skills && skill && artifactLink(skills, skill);
}
