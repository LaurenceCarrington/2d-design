// Defines the physical dimensions and limits for the generator workbench.
/** Generator families available in the shared profile workbench. */
export type Family =
  | 'box'
  | 'hinge'
  | 'gear'
  | 'kerf'
  | 'compartment'
  | 'jigsaw'
  | 'qr'
  | 'voronoi'
  | 'thickness'
  | 'clock'
  | 'sliding';
/** Parameter values indexed by the stable field keys. */
export type Values = Record<string, number | string>;
/** Default, unit and valid range for one profile parameter. */
export interface Field {
  key: string;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
}
/** A selectable engineering profile and its dimensional inputs. */
export interface Profile {
  id: string;
  label: string;
  description: string;
  fields: Field[];
  text?: { key: string; label: string; value: string };
}
/** Defines a numeric parameter, in millimetres by default. */
const n = (
  key: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step = 0.1,
  unit = 'mm',
): Field => ({ key, label, value, min, max, step, unit });
const width = n('width', 'Width', 120, 10, 2000),
  depth = n('depth', 'Depth', 80, 10, 2000),
  height = n('height', 'Height', 60, 10, 2000),
  thickness = n('thickness', 'Sheet thickness', 3, 0.5, 30, 0.05),
  gap = n('gap', 'Layout gap', 8, 1, 100),
  fit = n('fit', 'Joint clearance', 0.1, 0, 2, 0.01);
const box = [
  { ...width, label: 'Outside width' },
  { ...depth, label: 'Outside depth' },
  { ...height, label: 'Outside height' },
  thickness,
  n('finger', 'Target finger width', 10, 1, 100),
  fit,
  gap,
];
/** Whole-number controls have no physical unit. */
const count = (
  key: string,
  label: string,
  value: number,
  min: number,
  max: number,
) => n(key, label, value, min, max, 1, '');
const border = n('border', 'Border', 5, 1, 100);
const grid = [
  count('columns', 'Columns', 5, 2, 24),
  count('rows', 'Rows', 4, 2, 24),
];
const seed = count('seed', 'Random seed', 42, 1, 999999);
const hingeFields = [
  width,
  height,
  thickness,
  n('length', 'Cut length', 22, 2, 500),
  n('spacing', 'Row spacing', 3, 0.5, 100),
  n('bridge', 'Bridge length', 3, 0.5, 100),
  border,
  n('flex', 'Flexibility', 100, 50, 150, 1, '%'),
];
const dial = [
  n('diameter', 'Diameter', 240, 40, 1200),
  n('hole', 'Centre hole diameter', 8, 1, 50),
  n('tick', 'Hour mark length', 10, 1, 100),
];
/** Single-profile generators still share the same workbench controls. */
function single(
  id: Family,
  title: string,
  description: string,
  fields: Field[],
) {
  return {
    title,
    icon: id,
    profiles: [{ id, label: title, description, fields }],
  };
}
/** The workbench keeps parameter sets separate by profile ID. */
export const CATALOG: Record<
  Family,
  { title: string; icon: string; profiles: Profile[] }
> = {
  hinge: {
    title: 'Living Hinge',
    icon: 'hinge',
    profiles: [
      ['staggered', 'Staggered slots'],
      ['paired', 'Paired slots'],
      ['chevron', 'Chevron slots'],
    ].map(([id, label]) => ({
      id,
      label,
      fields: hingeFields,
      description:
        'A flexible panel with alternating cuts. Higher flexibility reduces row spacing. Bend across the rows and test your material first.',
    })),
  },
  gear: single(
    'gear',
    'Gear',
    '20° pressure angle involute spur gear. Match the module on both gears.',
    [
      count('teeth', 'Teeth', 24, 18, 180),
      n('module', 'Module', 2, 0.2, 10, 0.05),
      n('bore', 'Bore diameter', 6, 0, 500),
    ],
  ),
  kerf: single(
    'kerf',
    'Kerf Test',
    'Cut the strips, press them together and measure the remaining gap inside the frame.',
    [
      count('pieces', 'Strips', 10, 2, 40),
      n('strip', 'Strip width', 8, 2, 50),
      n('length', 'Strip length', 30, 5, 200),
      border,
      thickness,
    ],
  ),
  compartment: single(
    'compartment',
    'Compartment Box',
    'Open finger-jointed tray with removable cross-lapped dividers. Rows and columns count compartments.',
    [
      ...box,
      ...grid.map((field) => ({ ...field, min: 1 })),
      n('play', 'Divider clearance', 0.15, 0, 1, 0.01),
    ],
  ),
  sliding: single(
    'sliding',
    'Finger-jointed Sliding Lid Box',
    'Open finger-jointed body with a sliding cover. Glue spacer strips and retaining rails above the side walls. Height includes the tracks.',
    [
      ...box,
      n('play', 'Slide clearance', 0.3, 0.05, 2, 0.05),
      n('pull', 'Finger hole diameter', 12, 2, 50),
    ],
  ),
  jigsaw: single(
    'jigsaw',
    'Jigsaw Puzzle',
    'Each shared seam is cut once. Change the seed to vary tab positions and direction.',
    [width, height, ...grid, n('tab', 'Tab depth', 20, 10, 26, 1, '%'), seed],
  ),
  qr: {
    title: 'QR Code',
    icon: 'qr',
    profiles: ['M', 'H'].map((level) => ({
      id: 'qr-' + level,
      label:
        level === 'M' ? 'Medium error correction' : 'High error correction',
      description:
        'Filled vector modules for engraving. Keep the four-module white margin clear and scan a sample before production.',
      fields: [n('size', 'Code width including margin', 40, 10, 1000)],
      text: {
        key: 'content',
        label: 'Text or URL',
        value: 'https://example.com',
      },
    })),
  },
  voronoi: single(
    'voronoi',
    'Voronoi',
    'Cell openings separated by a continuous frame. Change the seed to explore different layouts.',
    [
      width,
      height,
      count('cells', 'Cells', 24, 3, 180),
      n('web', 'Web width', 2, 0.2, 50),
      border,
      seed,
    ],
  ),
  thickness: single(
    'thickness',
    'Material Thickness Test',
    'Test graduated slots from narrowest on the left to widest on the right.',
    [
      thickness,
      count('steps', 'Slots', 9, 3, 31),
      n('increment', 'Width increment', 0.05, 0.01, 1, 0.01),
      n('depth', 'Slot depth', 12, 2, 80),
      n('web', 'Tooth width', 4, 1, 30),
    ],
  ),
  clock: {
    title: 'Clock Face',
    icon: 'clock',
    profiles: [
      {
        id: 'numbered',
        label: 'Numbers and minute marks',
        description:
          'A round face with single-line numerals, minute ticks and a centre hole.',
        fields: [...dial, n('numeral', 'Number height', 20, 3, 100)],
      },
      {
        id: 'minimal',
        label: 'Hour marks only',
        description:
          'A simple dial with twelve hour markers and a centre hole.',
        fields: dial,
      },
    ],
  },
  box: {
    title: 'Box & finger joints',
    icon: 'box-net',
    profiles: [
      {
        id: 'finger-box',
        label: 'Closed finger-jointed box · 6 panels',
        description:
          'Outside dimensions. Complementary joints on all twelve edges; front/back panels own the corner blocks. Finger widths adjust evenly along each edge.',
        fields: box,
      },
      {
        id: 'open-box',
        label: 'Open finger-jointed box · 5 panels',
        description:
          'Open-top box with complementary bottom and vertical joints. Outside height includes the base thickness.',
        fields: box,
      },
    ],
  },
};
/** Returns fresh parameter values so changing one profile cannot alter defaults. */
export function defaults(profile: Profile): Values {
  return {
    ...Object.fromEntries(profile.fields.map((f) => [f.key, f.value])),
    ...(profile.text ? { [profile.text.key]: profile.text.value } : {}),
  };
}
