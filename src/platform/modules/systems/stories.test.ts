import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { storyExamples } from './stories.ts';

const Button = ({ label = 'Button', tone = 'plain' }: { label?: string; tone?: string }) =>
  createElement('button', { 'data-tone': tone }, label);

test('stories render as examples: functions, args, render, decorators, names, and the ones left out', () => {
  const Plain = () => createElement('b', null, 'plain');
  const Templated = Object.assign((args: { label: string }) => createElement(Button, args), {
    args: { label: 'Function args' },
  });
  const module = {
    default: {
      component: Button,
      args: { tone: 'brand' },
      decorators: [(Story: () => ReactNode) => createElement('div', { className: 'file' }, createElement(Story))],
      excludeStories: /Data$/,
    },
    Plain,
    Templated,
    Primary: { args: { label: 'Primary' } },
    Rendered: {
      name: 'Two buttons',
      args: { label: 'One' },
      render: (args: { label: string }) =>
        createElement('span', null, createElement(Button, args), createElement(Button, { label: 'Two' })),
      decorators: [(Story: () => ReactNode) => createElement('i', null, createElement(Story))],
    },
    TestOnly: { args: { label: 'Hidden' }, tags: ['!autodocs'] },
    MockData: { args: { label: 'data' } },
    Shared: [1, 2],
  };
  const names = ['Plain', 'Templated', 'Primary', 'Rendered', 'TestOnly', 'MockData', 'Shared'];
  const examples = storyExamples(module, names);
  assert.deepEqual(
    examples.map(e => [e.name, e.title]),
    [
      ['Plain', undefined],
      ['Templated', undefined],
      ['Primary', undefined],
      ['Rendered', 'Two buttons'],
    ],
  );
  const html = Object.fromEntries(examples.map(e => [e.name, renderToStaticMarkup(createElement(e.Component))]));
  assert.equal(html.Plain, '<div class="file"><b>plain</b></div>');
  assert.equal(html.Templated, '<div class="file"><button data-tone="brand">Function args</button></div>');
  assert.equal(html.Primary, '<div class="file"><button data-tone="brand">Primary</button></div>');
  // The story's decorators sit inside the file's.
  assert.equal(
    html.Rendered,
    '<div class="file"><i><span><button data-tone="brand">One</button><button data-tone="plain">Two</button></span></i></div>',
  );
});

test('a story tag wins over the file tag, and a file without a component keeps only renderable stories', () => {
  const module = {
    default: { tags: ['!autodocs'] },
    Shown: { tags: ['autodocs'], render: () => 'shown' },
    Hidden: { render: () => 'hidden' },
    ArgsOnly: { args: { label: 'no component' } },
  };
  assert.deepEqual(
    storyExamples(module, ['Shown', 'Hidden', 'ArgsOnly']).map(e => e.name),
    ['Shown'],
  );
});
