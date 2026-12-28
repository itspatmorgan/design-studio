// #studio/ui: the shell's building blocks a module renders with: navigation, home blocks, collections, documents
// and source editing. Studio's interface components are #studio/components. Browser code only.
/** What a module's app.tsx adds to the app: rail button, routes, home block, palette and menu entries. */
export type { ModuleApp } from '../app/modules.ts';
/** What a folder artifact's components get, and a page a module adds to prototypes. */
export type { FolderArtifactProps, PrototypePage } from '../app/modules.ts';
/** What palette entries receive: the manifest, the open prototype and navigation. */
export type { PaletteContext } from '../app/modules.ts';
/** One entry in a module's palette group, found by its label and keywords. */
export { PaletteItem } from '../app/shell/PaletteItem.tsx';
/** One entry a module adds to a prototype's menu. */
export type { PrototypeAction } from '../app/modules.ts';
/** A page that scrolls by itself: it reaches the window's top and clears the floating bar. */
export { PageScroll } from '../app/shell/PageScroll.tsx';
/** The shell's not-found page. */
export { NotFound } from '../app/shell/NotFound.tsx';
/** A section's side navigation and its parts. */
export {
  SectionNav,
  NavHeader,
  NavTitle,
  NavList,
  NavGroup,
  navLinkClass,
  navLinkStyle,
} from '../app/shell/nav/index.ts';
/** Arranges menu items into groups with dividers, dropping the ones that don't apply. */
export { menuGroups } from '../app/shell/menuGroups.ts';
/** A contributor's photo or initials. */
export { ContributorAvatar } from '../app/shell/ContributorAvatar.tsx';
/** A module's block on the home page, with a link to its section. */
export { HomeSection } from '../app/items/HomeSection.tsx';
/** A short hint for an empty home block. */
export { HomeHint } from '../app/items/HomeSection.tsx';
/** A section's list of items as cards or rows, with its view toggle and archived heading. */
export { Collection, ViewToggle, ArchivedHeading } from '../app/items/Collection.tsx';
/** One item in a Collection's card view. */
export { CollectionCard } from '../app/items/CollectionCard.tsx';
/** A captured cover's picture (src/platform/node/lib/covers.ts), and the key of the one taken of a file as it is now, by its
 * permanent ID, if there is one: a card shows the picture, and draws the file live only without one. */
export { CoverPicture, useCoverPicture } from '../app/items/ItemCover.tsx';
/** A prototype's file drawn live in a box, over its picture until it has drawn, for a page that plays the work itself; and
 * the hooks such a page needs: its box's size, whether it's near the screen, and whether there's a pointer. */
export { LivePreview } from '../app/items/LivePreview.tsx';
export { useHover, useNear, useSize } from '../app/items/onScreen.ts';
/** The grid of cards a collection's index draws, for a page that shows only cards. Its children are <li>s, one card each. */
export { ItemGrid } from '../app/items/ItemGrid.tsx';
/** One item in a Collection's list view, or in a home block. */
export { ItemRow } from '../app/items/ItemRow.tsx';
/** The "…" menu on any item's card, row or page header, given its actions in groups (only those that apply). */
export { ActionMenu } from '../app/items/ActionMenu.tsx';
/** The menu entry that features a prototype or one of its artifacts on the front page, or takes it off, for an Admin. A hook. */
export { useFeatureAction } from '../modules/prototypes/featured/feature.ts';
/** One entry in an ActionMenu. */
export type { MenuAction } from '../app/items/ActionMenu.tsx';
/** A compiled Markdown page with its title, description and table of contents. */
export { DocLayout } from '../app/docs/DocLayout.tsx';
/** The app path relative links in a shown document resolve from. */
export { DocBase } from '../app/docs/DocBase.ts';
/** Document typography for rendered content. */
export { Prose } from '../app/docs/Prose.tsx';
/** The source editor, given file access and a language. */
export { default as SourceEditor } from '../core/source/SourceEditor.tsx';
/** The file access and permission a SourceEditor is given. */
export type { SourceAccess } from '../core/source/access.ts';
/** A language the SourceEditor highlights. */
export type { SourceLanguage } from '../core/source/SourceEditor.tsx';
/** A prototype file's source editor, with read and write access and permissions resolved. */
export { default as ArtifactSource } from '../app/source/ArtifactSource.tsx';
/** The Source view toggle state, its shortcut and focus return, for a file page. */
export { useSourceView } from '../core/source/useSourceView.ts';
/** The authorized settings editor with stale-snapshot handling and restart coordination. */
export { useStudioSettings } from '../app/settings/useStudioSettings.ts';
/** Lazy Mermaid rendering shared by document content and standalone diagrams. */
export { MermaidDiagram } from '../app/diagrams/MermaidDiagram.tsx';

/** Shared artifact preparation and presentation; callers retain mounting and visibility policy. */
export { ArtifactHost } from '../app/artifacts/ArtifactHost.tsx';
/** Artifact host layout, interaction, and admission inputs. */
export type { ArtifactHostProps } from '../app/artifacts/ArtifactHost.tsx';

/** Shared file navigation with explicit owner creation, bundle and permission policies. */
export { default as FileTree } from '../app/files/FileTree.tsx';
/** Owner policies and props for shared file navigation. */
export type {
  CreationDialog,
  FileTreeContext,
  FileTreePolicy,
  FileTreeProps,
  NewFileOption,
} from '../app/files/FileTree.tsx';
/** Copyable error presentation for file-backed surfaces. */
export { default as FileError } from '../app/files/FileError.tsx';
