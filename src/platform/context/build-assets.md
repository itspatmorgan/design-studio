---
title: Module build assets
description: Named serializable assets with lazy loading, caching, and declared dependency watches.
toc: true
---

An enabled module can contribute `assets` from `build.ts`, alongside its manifest contribution. Each named asset declares `load({root, enabled})` and 1–64 repository-relative `watch` patterns. Names use lowercase letters, digits, and dashes. Watches use ordinary relative paths or Node glob patterns; absolute paths, traversal, and negation are rejected. Include every source dependency that affects the result, including shared types and compiler configuration. Module declaration changes require a server restart.

Asset values must contain JSON primitives, arrays, and plain objects. Do not include secrets or private contributor data: production assets are public viewing data.

Production computes declared assets during the build and emits hashed JSON files. Browser code loads the emitted files only when requested. Disabled or removed modules contribute no loaders or assets.

`#studio/data` exposes `loadModuleAsset<T>(module, asset)` and `subscribeModuleAsset(module, asset, listener)`. Subscription callbacks let the owner refresh its route or component when a watched source changes. Errors use the shared `ClientError` contract. The platform owns transport, caching, and watch dispatch; the module owns computation and its domain-specific presentation.

Systems contributes `systems/props`. Its owner extracts TypeScript component props; shared asset watches cover system sources, public/core types, compiler settings, and dependency declarations. There is no Systems-specific props endpoint or virtual module.
