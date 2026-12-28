// The visual types: the module's skills that carry a visual type's metadata.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadVisualTypes, parseSkill } from './visualTypes.ts';
import { typesFor } from './visuals.ts';

test('a visual type is a skill with a label, a short word and formats in its metadata', () => {
  const parsed = parseSkill(
    '---\nname: card\ndescription: A card.\nmetadata:\n  label: Card\n  formats: "card, scene"\n---\n\n# Card\n\nDo this.\n',
  );
  assert.deepEqual(parsed, {
    fields: { name: 'card', description: 'A card.' },
    metadata: { label: 'Card', formats: 'card, scene' },
    text: '# Card\n\nDo this.',
  });
  assert.equal(parseSkill('# No frontmatter'), null);
});

test('every visual type Visuals ships reads, with its instructions', () => {
  const { types, problems } = loadVisualTypes('.', []);
  assert.deepEqual(problems, []);
  assert.deepEqual(
    types.map(f => [f.id, f.file]),
    [
      ['article-cover', 'src/platform/modules/visuals/skills/article-cover/SKILL.md'],
      ['illustration', 'src/platform/modules/visuals/skills/illustration/SKILL.md'],
      ['interactive-graphic', 'src/platform/modules/visuals/skills/interactive-graphic/SKILL.md'],
      ['link-preview', 'src/platform/modules/visuals/skills/link-preview/SKILL.md'],
      ['product-scene', 'src/platform/modules/visuals/skills/product-scene/SKILL.md'],
      ['project-card', 'src/platform/modules/visuals/skills/project-card/SKILL.md'],
    ],
  );
  for (const visualType of types)
    assert.match(fs.readFileSync(visualType.file, 'utf8'), /## Compose it[\s\S]*## Check it/, visualType.id);
});

test('a system adds visual types for its prototypes, and changes the module’s, with skills of its own', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-types-'));
  const write = (name: string, text: string) => {
    const dir = path.join(root, 'src/systems/acme/skills', name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'SKILL.md'), text);
  };
  const load = () => loadVisualTypes(root, [{ key: 'acme', studioId: 'x'.repeat(16), dir: 'src/systems/acme' }]);
  const meta = (formats: string, more = '  gives: One.\n  ships: Exported.\n') =>
    `metadata:\n  label: K\n  short: K\n  group: Website\n  formats: ${formats}\n${more}`;
  write('use-it', '---\nname: use-it\ndescription: Not a visual type.\n---\n# Use it\n');
  write('launch', `---\nname: launch\ndescription: For launches.\n${meta('link-preview')}---\n# Launch\n\nDo this.`);
  // It changes how the module's is made, and the rest stays the module's.
  write('project-card', '---\nname: project-card\ndescription: Our card.\n---\n# Project card\n\nOur way.');
  const { types, problems } = load();
  assert.deepEqual(problems, []);
  assert.deepEqual(
    types.filter(type => type.system).map(type => type.id),
    ['launch', 'project-card'],
  );
  const card = (system: string | null) => typesFor(types, system).filter(type => type.id === 'project-card');
  assert.deepEqual(
    card('acme').map(type => [type.file, type.label, type.formats]),
    [['src/systems/acme/skills/project-card/SKILL.md', 'Project card', ['card']]],
  );
  assert.equal(card(null)[0]!.file, 'src/platform/modules/visuals/skills/project-card/SKILL.md');
  assert.ok(
    !typesFor(types, 'other').some(type => type.id === 'launch'),
    'only for the prototypes that use the system',
  );

  write('broken', `---\nname: broken\ndescription: x\n${meta('poster')}---\n# Broken\n`);
  write('empty', `---\nname: empty\ndescription: x\n${meta('link-preview')}---\n`);
  write('vague', `---\nname: vague\ndescription: x\n${meta('link-preview', '')}---\n# Vague\n\nDo this.`);
  const said = load().problems.join('\n');
  assert.match(said, /broken\/SKILL\.md needs formats/);
  assert.match(said, /empty\/SKILL\.md needs its instructions/);
  assert.match(said, /vague\/SKILL\.md needs `gives`/);
});
