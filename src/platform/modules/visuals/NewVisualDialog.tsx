// New visual, from the "+" beside a prototype's Artifacts heading (artifact.tsx). It asks for a
// short name (its folder's), its visual type or none, and a format (one the type uses, or any), adds it through the module's route (server.ts,
// create-visual), and opens its v01 once the manifest has it. v01 is an empty frame for an
// agent to draw, so creating it also copies the prompt that asks for it. It starts with no type, so a one-off never has to be
// called something it isn't.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { callModule, useManifest, type Manifest, type Prototype } from '#studio/data';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  toast,
} from '#studio/components';
import { FORMATS, type FormatId } from './lib/formats.ts';
import { data, skillLink, versionHref } from './shared.tsx';
import { GROUPS, typesFor } from './visuals.ts';

const NONE = 'none';
const ALL = Object.keys(FORMATS) as FormatId[];

export function NewVisualDialog({
  proto,
  open,
  onOpenChange,
  onCreated,
}: {
  proto: Prototype;
  open: boolean;
  onOpenChange(open: boolean): void;
  onCreated(receipt: { manifest: Manifest; path?: string }): void;
}) {
  const manifest = useManifest();
  const navigate = useNavigate();
  // The studio's visual types (visualTypes.ts), as the manifest carries them.
  const visualTypes = typesFor(data(manifest)?.types ?? [], proto.system);
  const [visualType, setVisualType] = useState(NONE);
  const chosen = visualTypes.find(f => f.id === visualType);
  // The skill that says how to make one: its text is the whole of what a type is, so the dialog links it.
  const instructions = chosen && skillLink(manifest, chosen);
  const formats: readonly FormatId[] = chosen?.formats ?? ALL;
  const [format, setFormat] = useState<string>(formats[0] ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  // The format follows the visual type, which uses only its own formats.
  useEffect(() => {
    if (!formats.includes(format as never)) setFormat(formats[0] ?? '');
  }, [formats, format]);
  // Open v01 once the manifest, rebuilt as its files appear, lists the visual with its version.
  useEffect(() => {
    const visual =
      created && data(manifest)?.visuals.find(v => v.versions.some(version => version.studioId === created));
    if (visual) {
      setCreated(null);
      setSaving(false);
      onCreated({ manifest });
      void navigate({ to: versionHref(visual) as never });
    }
  }, [created, manifest, navigate, onCreated]);
  const prototype = data(manifest)?.prototypes.find(p => p.studioId === proto.studioId);

  async function create(form: FormData) {
    setSaving(true);
    setError(null);
    const name = String(form.get('name') ?? '');
    try {
      const result = (await callModule('visuals', 'create-visual', {
        item: proto.studioId,
        name,
        type: chosen?.id ?? null,
        format,
      })) as {
        visual?: string;
        version?: string;
        error?: string;
      };
      if (!result?.visual || !result.version) throw new Error(result?.error ?? 'Couldn’t add this visual.');
      const skill = chosen ? ` and the ${chosen.id} skill (${chosen.file})` : '';
      const prompt = `Draw v01 of the visual "${name}" in "${prototype?.title ?? proto.title}" (${result.visual}/v01.tsx), following the use-visuals skill${skill}. Read the prototype's documents first, if it has any. It should show: `;
      await navigator.clipboard.writeText(prompt).then(
        () => toast.add({ title: 'Visual added. Its prompt is copied for your agent.' }),
        () => toast.add({ title: 'Visual added' }),
      );
      setCreated(result.version);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={o => {
        setError(null);
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <form key={String(open)} action={create} className='grid gap-4'>
          <DialogHeader>
            <DialogTitle>New visual</DialogTitle>
            <DialogDescription>
              One image at one format, made better version by version. It starts as an empty v01 for your agent to draw.
            </DialogDescription>
          </DialogHeader>
          <label className='grid gap-1.5 text-sm font-medium'>
            Name
            <Input name='name' required maxLength={40} autoFocus placeholder='Launch post' />
            <span className='text-xs font-normal text-muted-foreground'>
              A few words to remember it by. It names its folder, so you can rename it there.
            </span>
          </label>
          <div className='grid gap-4'>
            <div className='grid gap-1.5'>
              <label id='visual-type-label' className='text-sm font-medium'>
                Visual type
              </label>
              <Select
                items={[{ value: NONE, label: 'None' }, ...visualTypes.map(f => ({ value: f.id, label: f.label }))]}
                value={visualType}
                onValueChange={value => {
                  if (value) setVisualType(value);
                }}
              >
                <SelectTrigger aria-labelledby='visual-type-label' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={NONE}>None</SelectItem>
                  </SelectGroup>
                  {GROUPS.map(group => ({ group, types: visualTypes.filter(f => f.group === group) }))
                    .filter(({ types }) => types.length)
                    .map(({ group, types }) => (
                      <SelectGroup key={group}>
                        <SelectLabel>{group}</SelectLabel>
                        {types.map(f => (
                          <SelectItem key={f.id} value={f.id}>
                            {f.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className='grid gap-1.5'>
              <label id='visual-format-label' className='text-sm font-medium'>
                Format
              </label>
              <Select
                items={formats.map(id => ({
                  value: id,
                  label: `${FORMATS[id].label} · ${FORMATS[id].width}×${FORMATS[id].height}`,
                }))}
                value={format}
                onValueChange={value => {
                  if (value) setFormat(value);
                }}
              >
                <SelectTrigger aria-labelledby='visual-format-label' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {formats.map(id => (
                    <SelectItem key={id} value={id}>
                      {FORMATS[id].label} · {FORMATS[id].width}×{FORMATS[id].height}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {/* What the chosen visual type gives, or what none means, and the skill that makes it. */}
          <p className='-mt-2 text-xs leading-5 text-muted-foreground'>
            {chosen?.gives ??
              'A one-off, or something new: any format, and no skill of its own. Choose a type for something this studio makes often.'}{' '}
            {instructions && (
              <Link
                {...instructions}
                onClick={() => onOpenChange(false)}
                className='text-foreground underline decoration-foreground/25 underline-offset-2 hover:decoration-foreground'
              >
                Read its skill
              </Link>
            )}
          </p>
          {error && (
            <p role='alert' className='text-sm text-destructive'>
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type='submit' disabled={saving}>
              {saving ? 'Adding' : 'Add visual'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
