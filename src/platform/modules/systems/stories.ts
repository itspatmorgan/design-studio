import { createElement, type ComponentType, type ReactNode } from 'react';

// A Storybook file's stories as a component page's examples. Storybook files follow the open Component Story
// Format (https://storybook.js.org/docs/api/csf): the default export is the file's settings, and each other export
// named with a capital is one story, written as a function or as an object of args, a render function, or both.
// Only what a page of examples needs is read: args, render, component, name, decorators, tags, and which exports
// are stories. Storybook's own add-ons, loaders and play functions don't run here, and a story that needs them
// fails on its own, with the others still showing.

type Args = Record<string, unknown>;
type Decorator = (Story: ComponentType, context: StoryContext) => ReactNode;
type StoryContext = { args: Args; argTypes: Args; parameters: Args; globals: Args; name: string; viewMode: 'docs' };
type Settings = {
  component?: ComponentType<Args>;
  args?: Args;
  argTypes?: Args;
  parameters?: Args;
  render?: (args: Args, context: StoryContext) => ReactNode;
  decorators?: Decorator | Decorator[];
  tags?: string[];
  name?: string;
  includeStories?: string[] | RegExp;
  excludeStories?: string[] | RegExp;
};

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const list = <T>(value: T | T[] | undefined): T[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];
const matches = (name: string, pattern: string[] | RegExp | undefined) =>
  Array.isArray(pattern) ? pattern.includes(name) : pattern instanceof RegExp ? pattern.test(name) : false;

// A story left off Storybook's docs page ("!autodocs") or out of its sidebar ("!dev") is left off this page too.
// A tag on the story wins over the same tag on the file, as in Storybook.
const hidden = (tags: string[]) => ['autodocs', 'dev'].some(tag => tags.lastIndexOf(`!${tag}`) > tags.lastIndexOf(tag));

export type StoryExample = { name: string; title?: string; Component: ComponentType };

// The stories a Storybook module offers, each as a component that renders it. `names` is every export named with
// a capital, in the order the file lists them.
export function storyExamples(module: Record<string, unknown>, names: string[]): StoryExample[] {
  const meta: Settings = record(module.default) ? (module.default as Settings) : {};
  const examples: StoryExample[] = [];
  for (const name of names) {
    const value = module[name];
    if (meta.includeStories && !matches(name, meta.includeStories)) continue;
    if (matches(name, meta.excludeStories)) continue;
    // A function story renders as a component; its settings, if any, are properties on the function (CSF 2).
    const story: Settings = typeof value === 'function' ? { ...(value as Settings) } : record(value) ? value : {};
    if (typeof value !== 'function' && !record(value)) continue;
    const render =
      typeof value === 'function'
        ? (args: Args) => createElement(value as ComponentType<Args>, args)
        : (story.render ?? meta.render);
    const component = story.component ?? meta.component;
    if (!render && !component) continue; // An object that is neither a story nor renderable, such as shared data.
    if (hidden([...(meta.tags ?? []), ...(story.tags ?? [])])) continue;
    const args = { ...meta.args, ...story.args };
    const context: StoryContext = {
      args,
      argTypes: { ...meta.argTypes, ...story.argTypes },
      parameters: { ...meta.parameters, ...story.parameters },
      globals: {},
      name: story.name ?? name,
      viewMode: 'docs',
    };
    const Base = () => (render ? render(args, context) : createElement(component!, args));
    // Decorators wrap the story innermost first: the story's own, then the file's.
    const Component = [...list(story.decorators), ...list(meta.decorators)].reduce<ComponentType>(
      (Story, decorate) => () => decorate(Story, context),
      Base,
    );
    examples.push({ name, title: story.name, Component });
  }
  return examples;
}
