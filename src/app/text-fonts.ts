// Loads Vectora's bundled text fonts and optional single-line engraving data on demand.
import type { Font } from 'opentype.js';

/** Locally bundled font and, where available, its original single-line source. */
export interface TextFontDefinition {
  readonly id: string;
  readonly name: string;
  readonly file: string;
  readonly strokeFile?: string;
}
export const TEXT_FONTS: readonly TextFontDefinition[] = [
  { id: 'lato', name: 'Lato', file: 'Lato-Regular.ttf' },
  {
    id: 'pt-serif',
    name: 'PT Serif',
    file: 'PTSerif-Regular.ttf',
  },
  {
    id: 'space-mono',
    name: 'Space Mono',
    file: 'SpaceMono-Regular.ttf',
  },
  {
    id: 'hershey',
    name: 'Hershey Sans 1-stroke',
    file: 'HersheySans1-Display.ttf',
    strokeFile: 'HersheySans1.json',
  },
  {
    id: 'relief-single-line',
    name: 'Relief Single Line',
    file: 'ReliefSingleLineOutline-Regular.otf',
    strokeFile: 'ReliefSingleLineSVG-Regular.json',
  },
  {
    id: 'free-mono',
    name: 'FreeMono',
    file: 'FreeMono.ttf',
  },
  {
    id: 'inter',
    name: 'Inter',
    file: 'Inter-Regular.ttf',
  },
  {
    id: 'jetbrains-mono',
    name: 'JetBrains Mono',
    file: 'JetBrainsMono-Regular.ttf',
  },
  {
    id: 'oswald',
    name: 'Oswald',
    file: 'Oswald-Regular.ttf',
  },
  {
    id: 'montserrat',
    name: 'Montserrat',
    file: 'montserrat-regular.ttf',
  },
  {
    id: 'bebas-neue',
    name: 'Bebas Neue',
    file: 'BebasNeue-Regular.ttf',
  },
  {
    id: 'allerta-stencil',
    name: 'Allerta Stencil',
    file: 'AllertaStencil-Regular.ttf',
  },
  {
    id: 'saira-stencil-one',
    name: 'Saira Stencil One',
    file: 'SairaStencilOne-Regular.ttf',
  },
];
// New text starts in Lato; all bundled, licensed faces are available to select.
export const DEFAULT_TEXT_FONT_ID = 'lato';
export const SELECTABLE_TEXT_FONTS = TEXT_FONTS;
/** Original font-space strokes; glyph advances remain defined by the display font. */
export interface StrokeFont {
  readonly unitsPerEm: number;
  readonly glyphs: Readonly<
    Record<string, { readonly path: string; readonly advance: number }>
  >;
}
/** Parsed geometry and browser display font for the same bundled face. */
export interface LoadedTextFont {
  readonly font: Font;
  readonly definition: TextFontDefinition;
  readonly strokes?: StrokeFont;
  readonly paper?: typeof import('paper');
}
const pending = new Map<string, Promise<LoadedTextFont>>();
/** Finds a known font without silently substituting an unknown project font. */
export function textFont(id: string): TextFontDefinition | undefined {
  return TEXT_FONTS.find((font) => font.id === id);
}
/** Loads and caches only a selected font, including stroke sources when necessary. */
export function loadTextFont(id: string): Promise<LoadedTextFont> {
  const cached = pending.get(id);
  if (cached) return cached;
  const definition = textFont(id);
  if (!definition)
    return Promise.reject(new Error('The text font is not available.'));
  const url = new URL(
    `${import.meta.env.BASE_URL}fonts/${definition.file}`,
    window.location.href,
  ).href;
  const request = (async () => {
    const [opentype, response, face, strokeResponse, paper] = await Promise.all(
      [
        import('opentype.js'),
        fetch(url),
        new FontFace(`2D Design ${id}`, `url("${url}")`).load(),
        definition.strokeFile
          ? fetch(
              new URL(
                `${import.meta.env.BASE_URL}fonts/${definition.strokeFile}`,
                window.location.href,
              ),
            )
          : undefined,
        definition.strokeFile ? import('paper') : undefined,
      ],
    );
    if (!response.ok || (strokeResponse && !strokeResponse.ok))
      throw new Error('Could not load the selected text font.');
    window.document.fonts.add(face);
    return {
      font: opentype.parse(await response.arrayBuffer()),
      definition,
      ...(strokeResponse
        ? { strokes: (await strokeResponse.json()) as StrokeFont }
        : {}),
      ...(paper ? { paper: paper.default } : {}),
    };
  })().catch((error: unknown) => {
    pending.delete(id);
    throw error;
  });
  pending.set(id, request);
  return request;
}
