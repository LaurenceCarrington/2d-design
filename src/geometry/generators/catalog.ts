// Defines the physical dimensions and limits for the box joint generator.
/** Generator families available in the shared profile workbench. */
export type Family = 'box';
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
/** Available box joint profiles. */
export const CATALOG: Record<
  Family,
  { title: string; icon: string; profiles: Profile[] }
> = {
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
  return Object.fromEntries(profile.fields.map((f) => [f.key, f.value]));
}
