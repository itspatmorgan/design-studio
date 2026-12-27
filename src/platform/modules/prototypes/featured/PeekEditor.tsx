// Editing what a featured prototype's peek says, in place of its words, for an Admin (Board.tsx, the peek's Edit). Each field
// starts as what the peek says now. One left as its default is saved as no words at all, so it keeps following the
// prototype (featuredDefaults); clearing one does the same. Saved through the module's route (server.ts, featured: edit).
import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { Button } from '@/platform/systems/studio/components/button';
import { Input } from '@/platform/systems/studio/components/input';
import { Textarea } from '@/platform/systems/studio/components/textarea';
import { FEATURED_LIMITS, isFeaturedLink, type FeaturedDefaults, type FeaturedItem } from './featured';
import { changeFeatured } from './feature';

type Link = { label: string; href: string };
const same = (a: Link[], b: Link[]) =>
  a.length === b.length && a.every((link, i) => link.label === b[i]!.label && link.href === b[i]!.href);
const LABEL = 'grid gap-1.5 text-sm font-medium';

export function PeekEditor({
  feature,
  defaults,
  onDone,
}: {
  feature: FeaturedItem;
  /** What it says with no words of its own. */
  defaults: FeaturedDefaults;
  onDone: () => void;
}) {
  const [line, setLine] = useState(feature.line);
  const [title, setTitle] = useState(feature.title);
  const [summary, setSummary] = useState(feature.summary);
  const [links, setLinks] = useState<Link[]>(feature.links);
  const [saving, setSaving] = useState(false);
  const filled = links.filter(link => link.label.trim() || link.href.trim());
  const problem = filled.find(link => !link.label.trim())
    ? 'Give each link a label.'
    : filled.find(link => !isFeaturedLink(link.href.trim()))
      ? 'Links are a Studio address, like /prototypes/…, or an https URL.'
      : null;

  async function save() {
    setSaving(true);
    const words = (value: string, fallback: string) =>
      value.trim() && value.trim() !== fallback ? value.trim() : null;
    const kept = filled.map(link => ({ label: link.label.trim(), href: link.href.trim() }));
    const saved = await changeFeatured({
      op: 'edit',
      id: feature.id,
      words: {
        line: words(line, defaults.line),
        title: words(title, defaults.title),
        summary: summary.trim() || null,
        links: kept.length && !same(kept, defaults.links) ? kept : null,
      },
    });
    setSaving(false);
    if (saved) onDone();
  }

  return (
    <form
      className='grid gap-4'
      onSubmit={event => {
        event.preventDefault();
        if (!problem) void save();
      }}
      // The peek's keys (Escape closes, arrows step) wait while you type; Escape here leaves editing instead, and ⌘↵ saves.
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape') onDone();
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !problem) void save();
      }}
    >
      <label className={LABEL}>
        Line
        <Input
          value={line}
          maxLength={FEATURED_LIMITS.line}
          placeholder={defaults.line}
          onChange={e => setLine(e.target.value)}
        />
      </label>
      <label className={LABEL}>
        Title
        <Input
          value={title}
          maxLength={FEATURED_LIMITS.title}
          placeholder={defaults.title}
          autoFocus
          onChange={e => setTitle(e.target.value)}
        />
      </label>
      <label className={LABEL}>
        Summary
        <Textarea
          value={summary}
          maxLength={FEATURED_LIMITS.summary}
          rows={4}
          placeholder='What the work is, and why it matters'
          onChange={e => setSummary(e.target.value)}
        />
      </label>
      <fieldset className='grid gap-2'>
        <legend className='mb-1.5 text-sm font-medium'>Links, first one first</legend>
        {links.map((link, i) => (
          <div key={i} className='flex items-center gap-2'>
            <Input
              aria-label={`Link ${i + 1} label`}
              className='w-32 shrink-0'
              value={link.label}
              maxLength={FEATURED_LIMITS.label}
              placeholder='Label'
              onChange={e => setLinks(was => was.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)))}
            />
            <Input
              aria-label={`Link ${i + 1} address`}
              value={link.href}
              placeholder='/prototypes/… or https://…'
              onChange={e => setLinks(was => was.map((l, j) => (j === i ? { ...l, href: e.target.value } : l)))}
            />
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              aria-label={`Remove link ${i + 1}`}
              onClick={() => setLinks(was => was.filter((_, j) => j !== i))}
            >
              <HugeiconsIcon icon={Cancel01Icon} />
            </Button>
          </div>
        ))}
        {links.length < FEATURED_LIMITS.links && (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='justify-self-start'
            onClick={() => setLinks(was => [...was, { label: '', href: '' }])}
          >
            <HugeiconsIcon icon={Add01Icon} data-icon='inline-start' /> Add link
          </Button>
        )}
        {!filled.length && <p className='text-xs text-muted-foreground'>With no links, it links to the work itself.</p>}
      </fieldset>
      {problem && (
        <p role='alert' className='text-xs text-destructive'>
          {problem}
        </p>
      )}
      <div className='flex justify-end gap-2'>
        <Button type='button' variant='outline' onClick={onDone}>
          Cancel
        </Button>
        <Button type='submit' disabled={saving || Boolean(problem)}>
          {saving ? 'Saving' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
