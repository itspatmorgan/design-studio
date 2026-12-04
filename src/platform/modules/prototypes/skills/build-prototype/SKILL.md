---
name: build-prototype
description: "Create or edit a Design Studio prototype view using its assigned system. Use for implementation of interactive screens and flows."
---

# Build Prototype

Inspect an existing prototype with `pnpm studio context src/prototypes/<key>/<id> --json`. Read its reported system entry and relevant guidance; the command resolves facts, not task relevance. Read the prototype contract ([src/platform/modules/prototypes/README.md](../../README.md)) sections needed for metadata, links, dependencies, or styles.

## Create and edit

- Create prototypes with `pnpm new "Prototype Name"`. Do not copy a whole prototype folder as a substitute for this command.
- A **Duplicate** action creates a separate exploration. If metadata has `rebuild`, read its target system guidance as well as the currently assigned system. Work only in the copy; migrate implementation and `systemId` together, verify it, then remove `rebuild`. Preserve the original. The target is a request, not the current runtime assignment.
- Write new views as `.tsx` with a default-exported React component. Keep helper files under underscore names, such as `_components/`.
- Replace the `emptyView` export when implementing an empty view.
- Use the assigned design system as a toolkit. Build local components when the experiment needs them.
- For `systemId: null`, use local components and CSS Modules; no existing system is assigned. Do not replace this explicit choice with the studio default.
- Follow that system's component APIs, token conventions, and icon library. For starter components, use Base UI's `render` prop instead of `asChild`.
- Rebuild system-consuming views when the assignment changes. Preserve independent documents, diagrams and canvas scenes unless their content needs revision. A missing system does not prevent reading these artifacts locally; publication still waits for the rebuild.
- When changing files directly, update metadata and internal links using the prototype contract. Report incoming links for other owners to update.

## Dependencies and styles

Follow the static asset convention ([src/platform/context/assets.md](../../../../context/assets.md)) when adding images, logos, fonts, or shared static files.

Follow the prototype contract's dependency boundaries ([src/platform/modules/prototypes/README.md#dependency-boundaries](../../README.md#dependency-boundaries)). Use permitted dependencies and local styles.

A prototype imports only React and React DOM by package name. Icons come from the assigned system's icon library entry (for example `import { Plus } from '@/systems/<system>/libraries/icons'`; read the system's `system.ts` `libraries` for its entries). Links and navigation come from `@module/prototypes`: `<Link to="app/main">` and `navigate('app/main')` from `useNavigate()` take a prototype-relative path. Never import `lucide-react` or `@tanstack/react-router` directly. If the system has no icon entry, ask for one to be added to the system rather than importing the package.

Keep experiments local until an authorized shared change moves them into the system.

## Verify and save

Run `pnpm studio render src/prototypes/<key>/<id>` (`--view <file>` for one view). It opens each view in light and dark, reports console errors, page errors and failed requests, and saves screenshots. Repair what it reports and look at the screenshots. Check changed interactions and pop-ups too. Follow the Working in Studio section of `AGENTS.md` for build, asset, commit, and sharing requirements.
