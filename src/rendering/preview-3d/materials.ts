// Defines preview-only appearances; these do not change the document or exports.

/** Texture families used by preview materials; textures never affect fabrication geometry. */
export type PreviewTexture =
  'acrylic' | 'metal' | 'birch' | 'oak' | 'walnut' | 'mdf';

/** Supersampling preserves smooth silhouettes on 64 px material previews. */
export const MATERIAL_PREVIEW_PIXELS = 256;

/** A preview material combines a texture with adjustable surface properties. */
export interface PreviewMaterial {
  readonly name: string;
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly texture?: PreviewTexture;
  /** Uploaded image URL, owned by the material menu for its lifetime. */
  readonly textureUrl?: string;
  readonly category?: 'plastic' | 'metal' | 'wood';
  readonly textureTint?: string;
  /** Preview-only finish and laser edge tint; plywood plies are illustrative. */
  readonly finish?:
    'smooth' | 'glossy' | 'matte' | 'brushed' | 'polished' | 'grain';
  readonly cutColor?: string;
  readonly engraveColor?: string;
  readonly plywood?: boolean;
  /** Optional preview-only colour tint, brightness and opacity overrides. */
  readonly colorOverride?: string;
  readonly brightness?: number;
  readonly opacity?: number;
}

/** Returns the tint used for a material, preserving the natural colour of wood maps. */
export function previewMaterialTint(preset: PreviewMaterial): string {
  const isWood =
    preset.category === 'wood' ||
    ['birch', 'oak', 'walnut', 'mdf'].includes(preset.texture ?? '');
  return (
    preset.colorOverride ??
    (isWood ? (preset.textureTint ?? '#ffffff') : preset.color)
  );
}

/** Finds the hue of a hexadecimal tint; neutral colours use zero degrees. */
export function previewTintHue(tint: string): number {
  const red = parseInt(tint.slice(1, 3), 16) / 255;
  const green = parseInt(tint.slice(3, 5), 16) / 255;
  const blue = parseInt(tint.slice(5, 7), 16) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  if (!Number.isFinite(delta) || delta === 0) return 0;
  const sector =
    max === red
      ? (green - blue) / delta
      : max === green
        ? (blue - red) / delta + 2
        : (red - green) / delta + 4;
  return ((Math.round(sector * 60) % 360) + 360) % 360;
}

/** Converts a hue in degrees to a fully saturated tint for the preview material. */
export function previewHueTint(degrees: number): string {
  const hue = (((degrees % 360) + 360) % 360) / 60;
  const intermediate = 1 - Math.abs((hue % 2) - 1);
  const channels =
    hue < 1
      ? [1, intermediate, 0]
      : hue < 2
        ? [intermediate, 1, 0]
        : hue < 3
          ? [0, 1, intermediate]
          : hue < 4
            ? [0, intermediate, 1]
            : hue < 5
              ? [intermediate, 0, 1]
              : [1, 0, intermediate];
  return `#${channels
    .map((value) =>
      Math.round(value * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Neutral appearance used whenever a fresh preview is opened. */
export const DEFAULT_PREVIEW_MATERIAL: PreviewMaterial = {
  name: 'Neutral',
  color: '#d4d0c9',
  roughness: 0.85,
  metalness: 0,
};

/** Grouped swatches are visual presets, not material specifications. */
export const PREVIEW_MATERIALS = [
  {
    name: 'Plastics',
    materials: [
      {
        name: 'White acrylic',
        finish: 'glossy',
        color: '#eeeae2',
        roughness: 0.3,
        metalness: 0,
        texture: 'acrylic',
      },
      {
        name: 'Black acrylic',
        finish: 'glossy',
        color: '#24272a',
        roughness: 0.3,
        metalness: 0,
        texture: 'acrylic',
      },
      {
        name: 'Blue acrylic',
        finish: 'smooth',
        opacity: 0.93,
        color: '#4279aa',
        roughness: 0.23,
        metalness: 0,
        texture: 'acrylic',
      },
      {
        name: 'Red acrylic',
        finish: 'glossy',
        color: '#ad3038',
        roughness: 0.3,
        metalness: 0,
        texture: 'acrylic',
      },
      {
        name: 'Green acrylic',
        finish: 'matte',
        color: '#397b54',
        roughness: 0.55,
        metalness: 0,
        texture: 'acrylic',
      },
      {
        name: 'Yellow acrylic',
        finish: 'glossy',
        color: '#e7b82b',
        roughness: 0.25,
        metalness: 0,
        texture: 'acrylic',
      },
      {
        name: 'Purple acrylic',
        finish: 'glossy',
        color: '#8154a5',
        roughness: 0.27,
        metalness: 0,
        texture: 'acrylic',
      },
      {
        name: 'Clear acrylic',
        finish: 'smooth',
        color: '#e7f2f5',
        roughness: 0.12,
        metalness: 0,
        opacity: 0.35,
        texture: 'acrylic',
      },
    ],
  },
  {
    name: 'Metals',
    materials: [
      {
        name: 'Aluminium',
        finish: 'brushed',
        cutColor: '#838b8f',
        engraveColor: '#666d70',
        color: '#b4bcc1',
        roughness: 0.38,
        metalness: 0.7,
        texture: 'metal',
      },
      {
        name: 'Brass',
        finish: 'polished',
        cutColor: '#8b6a33',
        engraveColor: '#765b33',
        color: '#b79552',
        roughness: 0.22,
        metalness: 0.65,
        texture: 'metal',
      },
      {
        name: 'Copper',
        finish: 'polished',
        cutColor: '#854936',
        engraveColor: '#713e31',
        color: '#ae6d52',
        roughness: 0.25,
        metalness: 0.65,
        texture: 'metal',
      },
      {
        name: 'Steel',
        finish: 'brushed',
        cutColor: '#586167',
        engraveColor: '#454e54',
        color: '#737e85',
        roughness: 0.45,
        metalness: 0.75,
        texture: 'metal',
      },
      {
        name: 'Gold',
        finish: 'polished',
        cutColor: '#9a742a',
        engraveColor: '#806126',
        color: '#d5a63d',
        roughness: 0.18,
        metalness: 0.8,
        texture: 'metal',
      },
      {
        name: 'Bronze',
        finish: 'polished',
        cutColor: '#765039',
        engraveColor: '#64412e',
        color: '#a9784f',
        roughness: 0.32,
        metalness: 0.75,
        texture: 'metal',
      },
      {
        name: 'Titanium',
        finish: 'brushed',
        cutColor: '#656a70',
        engraveColor: '#51565c',
        color: '#92979d',
        roughness: 0.42,
        metalness: 0.75,
        texture: 'metal',
      },
      {
        name: 'Chrome',
        finish: 'polished',
        cutColor: '#89949b',
        engraveColor: '#68747d',
        color: '#d0d5d8',
        roughness: 0.1,
        metalness: 0.9,
        texture: 'metal',
      },
    ],
  },
  {
    name: 'Woods',
    materials: [
      {
        name: 'Birch',
        finish: 'grain',
        cutColor: '#68452d',
        engraveColor: '#875c38',
        plywood: true,
        color: '#ddc6a0',
        roughness: 0.85,
        metalness: 0,
        texture: 'birch',
      },
      {
        name: 'Oak',
        finish: 'grain',
        cutColor: '#68402a',
        engraveColor: '#765038',
        plywood: true,
        color: '#b88c5d',
        roughness: 0.85,
        metalness: 0,
        texture: 'oak',
      },
      {
        name: 'Walnut',
        finish: 'grain',
        cutColor: '#493024',
        engraveColor: '#5d3a28',
        plywood: true,
        color: '#6f4d3a',
        roughness: 0.85,
        metalness: 0,
        texture: 'walnut',
      },
      {
        name: 'MDF',
        finish: 'matte',
        cutColor: '#725039',
        engraveColor: '#8e6340',
        color: '#c0a27d',
        roughness: 0.9,
        metalness: 0,
        texture: 'mdf',
      },
      {
        name: 'Maple',
        finish: 'grain',
        cutColor: '#735036',
        engraveColor: '#987044',
        plywood: true,
        color: '#e0b785',
        textureTint: '#e4c292',
        roughness: 0.82,
        metalness: 0,
        texture: 'birch',
      },
      {
        name: 'Cherry',
        finish: 'grain',
        cutColor: '#603b2b',
        engraveColor: '#774b35',
        plywood: true,
        color: '#b6795c',
        textureTint: '#e5ac93',
        roughness: 0.78,
        metalness: 0,
        texture: 'oak',
      },
      {
        name: 'Mahogany',
        finish: 'grain',
        cutColor: '#48271e',
        engraveColor: '#603428',
        plywood: true,
        color: '#754435',
        textureTint: '#c88879',
        roughness: 0.76,
        metalness: 0,
        texture: 'walnut',
      },
      {
        name: 'Ash',
        finish: 'grain',
        cutColor: '#70533b',
        engraveColor: '#8b6b4d',
        plywood: true,
        color: '#d8c6a2',
        textureTint: '#f1e7ca',
        roughness: 0.84,
        metalness: 0,
        texture: 'birch',
      },
    ],
  },
] as const satisfies readonly {
  name: string;
  materials: readonly PreviewMaterial[];
}[];
