# UI icons

Use Phosphor Regular as the application's reference style. Import individual SVG assets as raw strings, then pass them to `createIcon`:

```ts
import someIcon from '@phosphor-icons/core/regular/circle.svg?raw';
import { createIcon } from './icon';

const icon = createIcon(someIcon, { size: 24 });
```

Choose the specific asset needed by a future feature; do not import the full icon collection, use icon fonts, or load a CDN script. The helper accepts only trusted SVG sources: it parses SVG but does not sanitize untrusted input. It preserves the original viewBox and geometry. The default size is 24 CSS pixels; pass a positive size when needed. Icons use `currentColor` and inherit their surrounding text color; CSS can override their displayed dimensions or color.

Icons returned by the helper are decorative and hidden from assistive technology. A future icon button must have its own accessible name, such as an `aria-label` or visible text. Use kebab-case names for custom SVG files and choose names that describe their function.

Phosphor Icons is MIT licensed, copyright © 2023 Phosphor Icons. The full notice is in `public/licenses/phosphor-icons.txt` and is copied into the production build; retain it when distributing Phosphor assets.
