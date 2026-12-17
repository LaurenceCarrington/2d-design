// Generator guides share the menu's labels, icons and millimetre profile defaults.
import { GENERATOR_TOOLS } from './tool-catalog';
import type { HelpTopic } from './help-topics';

/** Each new generator has a dedicated guide in addition to the original Box Joint page. */
type GuideId = Exclude<keyof typeof GENERATOR_TOOLS, 'generator-box'>;

/** Worked examples use the first profile shown when opening a new project. */
const guides: Record<GuideId, Pick<HelpTopic, 'caption' | 'steps' | 'tip'>> = {
  'generator-hinge': {
    caption:
      'Staggered cuts leave short bridges of material between neighbouring rows.',
    steps: [
      [
        '1. Choose a pattern',
        'Open Generators → Living Hinge. Try Staggered slots for alternating rows, Paired slots for two rows at a time or Chevron slots for angled cuts.',
      ],
      [
        '2. Size the flexible area',
        'Set Width and Height for the whole panel. Enter the measured Sheet thickness and leave a Border around the slits. With a 120 × 60 mm panel and a 5 mm border, the available area is 110 × 50 mm.',
      ],
      [
        '3. Adjust the bend',
        'Cut length sets the slit length. Bridge length sets the uncut gap along a row. Try 22 mm cuts and 3 mm bridges. With 3 mm Row spacing, raising Flexibility from 100% to 125% reduces the row pitch to 2.4 mm.',
      ],
      [
        '4. Test a sample',
        'Choose Insert paths on a Cut layer. Check the outer rectangle and open slits. Test a small panel in the same material and grain direction before using the pattern in your design.',
      ],
    ],
    tip: 'Flexibility controls row density. If bridges break, try wider spacing or longer bridges. If the preview rejects the panel, leave room for three rows and one and a half repeats.',
  },
  'generator-compartment': {
    caption:
      'The five tray panels and two sets of slotted strips make a removable divider grid.',
    steps: [
      [
        '1. Size the tray',
        'Open Generators → Compartment Box. Enter outside width, depth and height, then the actual Sheet thickness. Use Target finger width and Joint clearance for the walls and base.',
      ],
      [
        '2. Count the compartments',
        'Columns and Rows count spaces. Five columns and four rows make 20 compartments using four column dividers and three row dividers. Set one count to 1 for parallel strips.',
      ],
      [
        '3. Check the slots',
        'Divider clearance widens the slots and shortens the strips slightly. For 3 mm material and 0.15 mm clearance, the nominal slots are 3.15 mm wide. Check Cell size and use Layout gap to separate the flat pieces.',
      ],
      [
        '4. Assemble',
        'Insert paths on a Cut layer. Use Guides to identify the row strips (R) and column strips (C) before cutting. Assemble the tray. Face the two sets of slots towards each other, slide them together and lower the grid into the tray.',
      ],
    ],
    tip: 'If the walls fit but the dividers bind, adjust Divider clearance. Joint clearance only changes the finger joints.',
  },
  'generator-sliding': {
    caption:
      'Five body panels, a lid, two spacers, two retaining rails and a rear stop make eleven parts.',
    steps: [
      [
        '1. Set the dimensions',
        'Open Generators → Finger-jointed Sliding Lid Box. Enter outside dimensions and Sheet thickness. The height includes two sheet thicknesses for the tracks. At 60 mm high with 3 mm sheets the body is 54 mm high.',
      ],
      [
        '2. Fit the lid',
        'Joint clearance controls the body fingers. Slide clearance allows movement between the spacers. With 120 mm outside width, 3 mm walls and 0.3 mm slide clearance, the lid is 113.7 mm wide. Choose a Finger hole diameter that fits between the rails.',
      ],
      [
        '3. Identify the parts',
        'Turn on Guides and locate the lid with its circular pull, the narrow spacers, the wider rails and the single stop. Insert paths and check the arrangement against the sheet.',
      ],
      [
        '4. Build the tracks',
        'Assemble the body. Place the spacers on the side walls and the stop between them at the back. Fit each wider rail flush with the outside edge so it overhangs the lid. Leave vertical play using a thin shim when bonding the rails. Slide the lid in from the front.',
      ],
    ],
    tip: 'If the lid rubs on top, check the height under the rails. If it binds along the sides, check slide clearance and rail alignment.',
  },
  'generator-gear': {
    caption:
      'The centre bore and toothed outline are separate paths. The two dashed circles mark the base and pitch diameters.',
    steps: [
      [
        '1. Define the teeth',
        'Open Generators → Gear. Choose 18 to 180 teeth and a Module in millimetres. This generator uses a fixed 20° pressure angle. Increasing module enlarges each tooth and the whole gear.',
      ],
      [
        '2. Fit the shaft',
        'Enter Bore diameter or use zero for a solid centre. Check the root diameter to see how much material surrounds the bore. Use the tip diameter for the overall space required.',
      ],
      [
        '3. Position a pair',
        'Use the same module on both gears. Pitch diameter equals teeth multiplied by module. At module 2, gears with 24 and 36 teeth have pitch diameters of 48 and 72 mm. Place their centres 60 mm apart, half the sum.',
      ],
      [
        '4. Check the mesh',
        'Insert each gear separately. Rotate one until its teeth line up with the gaps in the other. Test a sample pair before making the final parts.',
      ],
    ],
    tip: 'The generated profile uses straight root relief. Check backlash and kerf on your sample because the generator does not add either allowance.',
  },
  'generator-kerf': {
    caption:
      'The ten strips share nine internal cuts. The two outer cuts against the frame bring the total to eleven.',
    steps: [
      [
        '1. Prepare the coupon',
        'Open Generators → Kerf Test. Choose the number of Strips, Strip width and Strip length. Keep a border wide enough to hold the frame together. Record the sheet thickness for this test.',
      ],
      [
        '2. Keep the cuts together',
        'Choose Insert paths on a Cut layer. Keep the outer frame, inner rectangle and dividing lines in place. Use the same material and settings as the intended job, with kerf compensation off.',
      ],
      [
        '3. Measure the gap',
        'Keep every strip in the frame. Push them together against one side without tilting them. Measure the single gap between the last strip and the opposite inside edge of the frame.',
      ],
      [
        '4. Calculate kerf',
        'Divide the gap by the strip count plus one. For ten strips and a 1.65 mm gap, divide 1.65 by 11 to get a cut width of 0.15 mm.',
      ],
    ],
    tip: 'Check whether the receiving software asks for full cut width or a per-side offset. For a 0.15 mm cut, half the width is 0.075 mm.',
  },
  'generator-thickness': {
    caption:
      'The small notch marks the narrowest end of the gauge. Slots widen from left to right.',
    steps: [
      [
        '1. Choose a range',
        'Open Generators → Material Thickness Test. Enter Sheet thickness, Slots and Width increment. With nine slots centred on 3 mm and a 0.05 mm increment, the widths run from 2.80 to 3.20 mm.',
      ],
      [
        '2. Size the teeth',
        'Set Slot depth for the length of contact you want to test. Tooth width sets the material left between adjacent slots. Check the first and last widths before inserting the gauge.',
      ],
      [
        '3. Try the fit',
        'Insert paths on a Cut layer. Cut a sample and try the mating sheet in successive slots, starting at the notched end. Find the fit needed for a sliding or snug joint.',
      ],
      [
        '4. Read the result',
        'Start with the first width and add one increment per move. The sixth slot in the example is 2.80 + 5 × 0.05 = 3.05 mm. Record the nominal width together with the cutting settings.',
      ],
    ],
    tip: 'The gauge measures fit under your cutting conditions. If every slot is loose or tight, shift the nominal thickness and repeat the test.',
  },
  'generator-jigsaw': {
    caption:
      'Five columns and four rows produce twenty pieces. The tabs on either side of a seam share one curve.',
    steps: [
      [
        '1. Set the finished size',
        'Open Generators → Jigsaw Puzzle. Enter Width and Height, then choose Columns and Rows. A 120 × 60 mm puzzle with five columns and four rows starts with 24 × 15 mm cells.',
      ],
      [
        '2. Adjust the tabs',
        'Tab depth is a percentage of the shorter cell dimension. In this example 20% gives 3 mm tabs. Change Random seed to vary the positions and directions. Keep the same seed and dimensions to reproduce a layout.',
      ],
      [
        '3. Check the seams',
        'Choose Insert paths. The border is a closed rectangle. Each interior row or column boundary is a single open Bézier path. Use Node Editing to adjust a tab and inspect nearby seams.',
      ],
      [
        '4. Add artwork',
        'Put any picture or lettering on its own layer. Keep the seams aligned with the artwork and check the receiving software processes each shared edge once.',
      ],
    ],
    tip: 'Each cell must be at least 5 mm in both directions. Enlarge the puzzle or reduce the row or column count if the pieces are too small.',
  },
  'generator-qr': {
    caption:
      'The black modules encode the example URL. The white border is the clear space needed around the code.',
    steps: [
      [
        '1. Enter the content',
        'Open Generators → QR Code. Replace the example in Text or URL with your own text or a complete link including https://. Encoding happens locally. The limit is 240 bytes, so some characters use more than one byte.',
      ],
      [
        '2. Choose error correction',
        'Medium is a starting point for clean artwork. High adds redundancy and can increase the number of modules. Compare the module size before choosing the final width.',
      ],
      [
        '3. Reserve clear space',
        'Code width including margin includes four blank modules on every side. The preview reports the margin in millimetres. Insert paths adds the dark shapes only. Keep the surrounding space clear when arranging the code or cropping an export.',
      ],
      [
        '4. Verify the result',
        'Use an Engrave layer and export filled artwork as SVG. Check the code against a light background at its intended size. Scan the finished sample and verify the decoded text or destination.',
      ],
    ],
    tip: 'If scanning fails, enlarge the code or shorten the content. Keep the width and height proportional and avoid changing individual modules.',
  },
  'generator-voronoi': {
    caption:
      'The outer rectangle is the panel. The irregular polygons are openings, with a continuous web between them.',
    steps: [
      [
        '1. Define the frame',
        'Open Generators → Voronoi. Set Width, Height and Border. A 120 × 60 mm panel with a 5 mm border leaves a 110 × 50 mm area for openings.',
      ],
      [
        '2. Choose the pattern',
        'Set Cells to the number of openings you want. Change Random seed to explore different arrangements without changing the count. Record the seed with the other settings to reproduce a favourite.',
      ],
      [
        '3. Size the web',
        'Web width sets the nominal material between neighbouring openings. Try 2 mm and inspect the narrowest bridges. Allow for the material removed along both edges of each bridge.',
      ],
      [
        '4. Inspect the panel',
        'Insert paths on a Cut layer. Open 3D Visualiser to check the frame and openings. If you edit an individual polygon, check that it stays clear of neighbouring paths.',
      ],
    ],
    tip: 'If the requested cells cannot fit, reduce Cells or increase the panel size before reducing Web width.',
  },
  'generator-clock': {
    caption:
      'The numbered dial has twelve hour positions, shorter minute ticks and a circular centre hole.',
    steps: [
      [
        '1. Pick a dial',
        'Open Generators → Clock Face. Choose Numbers and minute marks for a full dial or Hour marks only for a simpler face.',
      ],
      [
        '2. Match the movement',
        'Enter the face Diameter and Centre hole diameter. Check the shaft dimensions on the movement you plan to fit. Leave room for the hands and any mounting hardware.',
      ],
      [
        '3. Set the markings',
        'Adjust Hour mark length and, for the numbered profile, Number height. Check the double-digit numbers near the top. If the markings crowd the centre, shorten the marks, reduce the numbers or enlarge the face.',
      ],
      [
        '4. Separate cutting and scoring',
        'Insert paths. Keep the outside circle and centre hole on Cut. Move the open ticks and single-line numerals to a Score layer. Toggle each layer separately to check the two operations.',
      ],
    ],
    tip: 'The numbers are drawn as individual line segments. Select all segments of a digit together if you reposition it.',
  },
};

/** Follow the generator menu order automatically and reuse its names and icons. */
export const generatorGuides: HelpTopic[] = Object.values(GENERATOR_TOOLS)
  .filter((tool) => tool.id !== 'generator-box')
  .map((tool) => ({
    title: tool.label,
    icon: tool.icon,
    diagram: tool,
    ...guides[tool.id],
  }));
