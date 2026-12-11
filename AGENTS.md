# Project guidance

- Keep the project small and incremental. Add features only when requested; do not introduce speculative frameworks or placeholder implementations.
- Keep document state independent of the DOM and use millimetres for document coordinates. Keep screen coordinates separate and preserve the unbounded document plane when resizing the viewport.
- Accuracy for laser cutting comes first. Preserve the mathematical definitions of circles, arcs, and Béziers. Put future geometry operations behind a replaceable interface; use controlled curve approximation and appropriate precision when integrating Clipper2.
- Put startup in `src/app/`, document state in `src/document/`, geometry in `src/geometry/`, SVG rendering in `src/rendering/`, tools in `src/tools/`, background work in `src/workers/`, persistence in `src/storage/`, import/export in `src/io/`, and styles in `src/styles/`. Use kebab-case filenames.
- Put UI icons in `src/ui/icons/`. Use individual Phosphor Regular SVGs with the shared helper; follow that folder’s README for custom icons, accessibility, sizing, and licensing. Create custom icons only when requested.
- Add every implemented tool to `src/ui/tool-catalog.ts` so its menu entry and Search result use the same name, icon, and activation. Keep unfinished placeholders out of Search.
- Give each source file a short purpose comment, and comment every function and important type. Explain units, coordinate conversions, and non-obvious decisions concisely.
- Keep dependencies, build output, and temporary files out of source folders and Git. Validate changes with checks appropriate to the requested behavior.
