// Illustrated editor guides. Diagram coordinates belong only to the 360 × 108 viewBox.
import file from '@phosphor-icons/core/regular/file.svg?raw';
import layers from '@phosphor-icons/core/regular/stack.svg?raw';
import start from '@phosphor-icons/core/regular/compass.svg?raw';
import settings from '@phosphor-icons/core/regular/gear.svg?raw';
import { TOOL_CATALOG as tools, type ToolDefinition } from './tool-catalog';

/** Tool references keep instructions in sync with the labels and icons in Search. */
export interface HelpTopic {
  title: string;
  icon: string;
  diagram: string;
  caption: string;
  steps: [string | ToolDefinition, string][];
}

/** Draw the construction points shown on sample paths. */
function points(...positions: [number, number][]): string {
  return positions
    .map(([x, y]) => `<circle class="point" cx="${x}" cy="${y}" r="4"/>`)
    .join('');
}

const arrow = '<path class="accent" d="M160 54h40m-8-8 8 8-8 8"/>';

export const helpTopics: HelpTopic[] = [
  {
    title: 'Getting started',
    icon: start,
    diagram: `<rect x="35" y="24" width="100" height="60"/>${arrow}
    <rect x="225" y="24" width="100" height="60"/><circle class="accent" cx="244" cy="54" r="9"/>
    <path class="guide" d="M244 34v40m-14-20h28"/>`,
    caption:
      'Try drawing a luggage tag. Start with the outline, then add a hole for the cord.',
    steps: [
      [
        'Find a tool',
        'Open Search with the magnifying glass at the top right. Type Rectangle and choose it from the results. You can also pick it from the Shapes menu.',
      ],
      [
        'Draw the tag',
        'Drag from one corner to the opposite corner and release. Switch to Select, click the outline and open Properties. Set the width to 80 mm and the height to 40 mm.',
      ],
      [
        'Add a hole',
        'Choose Circle. Start just inside the left edge and drag outwards. Leave a gap between the circle and the rectangle so the hole stays inside the tag.',
      ],
      [
        'Look around',
        'Scroll or pinch to zoom. Hold Space and drag to move around the canvas. Zooming keeps the actual dimensions of your drawing unchanged.',
      ],
      [
        'Undo a change',
        'Press Ctrl+Z on Windows or Command+Z on Mac to undo the last edit. Open File and choose Save to keep an editable copy.',
      ],
    ],
  },
  {
    title: 'Select & move',
    icon: tools.select.icon,
    diagram: `<path class="guide" d="M35 13h100v82H35z"/><circle cx="85" cy="54" r="30"/>${arrow}
    <circle class="guide" cx="240" cy="54" r="30"/><circle class="accent" cx="295" cy="54" r="30"/>
    <path d="M240 54h55m-7-6 7 6-7 6"/>`,
    caption:
      'Drag around an object to select it, then drag the selection to its new position.',
    steps: [
      [
        tools.select,
        'Click an outline. Shift-click other outlines to add them to the selection, or drag from empty space to enclose several objects. Drag a selected object to move the group together.',
      ],
      [
        'Position and size',
        'Open Properties and enter X and Y values to position the selection. Use width and height to size it in millimetres.',
      ],
      [
        'Make copies',
        'Use Ctrl+C and Ctrl+V, or Command+C and Command+V on Mac. Move the pasted selection into place. For a regular arrangement, choose Array from the selection bar and set the rows, columns and spacing.',
      ],
      [
        'Change the outline',
        'Use Line weight and Line style on the selection bar. Choose Flip horizontal or Flip vertical to mirror the selection.',
      ],
    ],
  },
  {
    title: 'Shapes',
    icon: tools.rectangle.icon,
    diagram: `<rect x="24" y="24" width="80" height="60"/><circle cx="180" cy="54" r="35"/><path d="M296 14l11 27 29 2-23 19 8 29-25-16-25 16 8-29-23-19 29-2z"/>
    <path class="guide" d="M24 24l80 60M180 54h35M296 54V14"/>${points([24, 24], [104, 84], [180, 54], [215, 54], [296, 54], [296, 14])}`,
    caption:
      'Drag corner to corner for a rectangle. For a circle or star, drag from the centre to the edge.',
    steps: [
      [
        tools.rectangle,
        'Drag diagonally to set the width and height. Hold Shift while dragging for a square.',
      ],
      [
        tools.ellipse,
        'Drag across the area the ellipse should occupy. Hold Shift to fit a circle between opposite corners of a square.',
      ],
      [
        tools.circle,
        'Press at the centre, drag to set the radius and release. Use this when you know where the centre needs to sit.',
      ],
      [
        tools.polygon,
        'Drag from the centre towards a corner. While dragging, press ↑ or ↓ to change the number of sides. Try six for a hexagon.',
      ],
      [
        tools.star,
        'Drag from the centre to a tip. Press ↑ or ↓ during the drag to add or remove points.',
      ],
    ],
  },
  {
    title: 'Lines & curves',
    icon: tools.spline.icon,
    diagram: `<path d="M20 84L60 24 103 84 143 24"/><path class="accent" d="M215 84Q235-6 255 24T298 84Q318 114 338 24"/>
    ${points([20, 84], [60, 24], [103, 84], [143, 24], [215, 84], [255, 24], [298, 84], [338, 24])}`,
    caption:
      'The same four clicks give sharp corners with Polyline and flowing bends with Spline.',
    steps: [
      [
        tools.line,
        'Press at the first endpoint and drag to the other end. Release to finish the segment.',
      ],
      [
        tools.polyline,
        'Click once at each corner. Hold Shift to constrain the direction in 45° steps. Press Enter after the last corner.',
      ],
      [
        tools.spline,
        'Click points along the curve in order. Space them further apart for broad bends. Press Enter or double-click to finish.',
      ],
      [
        tools.freehand,
        'Hold down the pointer and draw in one continuous motion. Release at the end of the stroke.',
      ],
    ],
  },
  {
    title: 'Arcs',
    icon: tools['arc-three-point'].icon,
    diagram: `<path d="M28 76A65.21 65.21 0 0 1 152 76M208 76A65.21 65.21 0 0 1 332 76"/>${points([28, 76], [90, 31], [152, 76], [208, 76], [270, 31], [332, 76])}
    <text x="28" y="98">1</text><text x="90" y="20">2</text><text x="152" y="98">3</text>
    <text x="208" y="98">1</text><text x="270" y="20">3</text><text x="332" y="98">2</text>`,
    caption:
      'Follow the numbered clicks. Three-point arc passes through click 2. Start–end arc sets the bend with click 3.',
    steps: [
      [
        tools['arc-three-point'],
        'Click the start, a point on the bend and then the end. Keep the middle point off the straight line between the endpoints.',
      ],
      [
        tools['arc-endpoints'],
        'Click the two ends first. Move the pointer away from the line between them to change the height and side of the arc. Click again to finish.',
      ],
      [
        tools['arc-centre'],
        'Drag from the centre to set the radius and orientation of a semicircle. Hold Shift to snap the angle in 15° steps, then release.',
      ],
    ],
  },
  {
    title: 'Node editing',
    icon: tools['node-edit'].icon,
    diagram: `<path class="guide" d="M46 83H314M46 83L114 15M314 83L246 15"/><path d="M46 83C114 15 246 15 314 83"/>
    ${points([114, 15], [246, 15])}<path class="accent" d="M41 78h10v10H41zM309 78h10v10h-10z"/>`,
    caption:
      'Square nodes anchor the ends. Drag the round handles above the dashed line to bow the segment upwards.',
    steps: [
      [
        tools['node-edit'],
        'Click the outline to reveal its nodes. Drag a node to move it. Shift-click or drag around several nodes to edit them together.',
      ],
      [
        'Add or remove a point',
        'Double-click a segment to insert a node. Select a node and press Delete to remove it. Check the shape of the adjoining segments afterwards.',
      ],
      [
        'Control a bend',
        'Drag a curve handle to adjust the direction and depth of a bend. Make nodes smooth aligns the handles. Make nodes symmetric also matches their lengths.',
      ],
      [
        'Change a corner',
        'Select the corner and choose Fillet to round it or Chamfer to cut across it. Use a small value first so the change fits on both adjoining edges.',
      ],
      [
        'Open or close a path',
        'Use Split path at a selected node to break the outline. To join the ends of an open path, switch to Select and choose Close path on the selection bar.',
      ],
    ],
  },
  {
    title: 'Text',
    icon: tools.text.icon,
    diagram: `<text x="85" y="64" style="font-size:32px">ABC</text>${arrow}<path class="guide" d="M213 83Q275 14 337 83"/>
    <g style="font-size:32px"><text transform="translate(237 60) rotate(-30)">A</text><text x="275" y="44">B</text><text transform="translate(313 60) rotate(30)">C</text></g>`,
    caption: 'Pair a line of text with a curved guide to make an arched label.',
    steps: [
      [
        tools.text,
        'Click where the lettering should start and type. Press Shift+Enter for a new line and Enter to finish.',
      ],
      [
        'Set the lettering',
        'Switch to Select and click the text. Choose a Font on the selection bar and enter a Font size in millimetres.',
      ],
      [
        'Text along a path',
        'Draw a guide using an arc or spline. Select the text and Shift-click the guide so exactly those two objects are selected. Choose Text along a path.',
      ],
      [
        'Convert to path',
        'Save an editable copy first. Select the text and choose Convert to path to turn the letters into outlines you can reshape with Node Editing.',
      ],
    ],
  },
  {
    title: 'Images',
    icon: tools['insert-image'].icon,
    diagram: `<path fill="currentColor" stroke="none" d="M35 84V64h13V44h13V24h48v20h13v20h13v20z"/>${arrow}
    <path class="accent" d="M225 84V64h13V44h13V24h48v20h13v20h13v20z"/>${points([225, 84], [251, 24], [299, 24], [325, 84])}`,
    caption:
      'Tracing turns the edge of a solid image into a path with editable points.',
    steps: [
      [
        tools['insert-image'],
        'Choose a picture from your device. Use Select and Properties to position and size the image on your drawing.',
      ],
      [
        tools['raster-to-vector'],
        'Choose or drop an image into the tracing window. Compare Original and Binary to check which details the trace will keep. Adjust the threshold if details disappear or join together.',
      ],
      [
        'Choose a tracing method',
        'Use Outline for the boundary of a filled silhouette. Use Centre line for a single path down the middle of a drawn stroke.',
      ],
      [
        'Check the dimensions',
        'Set Insertion scale in millimetres per pixel. Check Output size, then choose Add to canvas. Zoom in and use Node Editing to tidy the paths.',
      ],
    ],
  },
  {
    title: 'Fills',
    icon: tools['fill-colour'].icon,
    diagram: `<rect class="solid" x="26" y="21" width="72" height="66"/><path class="accent" d="M144 33l12-12M144 51l30-30M144 69l48-48M144 87l66-66M162 87l54-54M180 87l36-36M198 87l18-18"/>
    ${Array.from({ length: 36 }, (_, i) => `<rect class="solid" x="${262 + i * 2}" y="21" width="2.1" height="66" opacity="${(i + 1) / 36}"/>`).join('')}
    <path d="M26 21h72v66H26zM144 21h72v66h-72zM262 21h72v66h-72z"/>`,
    caption:
      'From left to right, the same boundary holds a solid colour, a diagonal pattern and a linear gradient.',
    steps: [
      [
        'Find a closed area',
        'Choose a fill tool and hover inside the outline to check the region. Fills can be selected and moved separately from their outlines. If the preview escapes the area or never appears, zoom in and check for gaps between endpoints.',
      ],
      [
        tools['fill-colour'],
        'Click the colour swatch to open the colour picker. Choose a colour, then click inside the region.',
      ],
      [
        tools['fill-pattern'],
        'Choose a pattern and set the colour and opacity. Increase spacing for a more open pattern, rotate it with Angle and adjust the line width. Click inside the outline to apply it.',
      ],
      [
        tools['fill-gradient'],
        'Pick the start and end colours. Choose Linear for a transition across the shape or Radial for colour spreading out from the centre. For a linear gradient, set Angle to rotate the transition. Click inside the region.',
      ],
      [
        tools['delete-fill'],
        'Click the filled area to clear it and keep its outline. You can then apply another fill.',
      ],
    ],
  },
  {
    title: 'Deleting',
    icon: tools.dissect.icon,
    diagram: `<path d="M60 16v76m50-76v76M20 54h40m50 0h40M250 16v76m50-76v76M210 54h40m50 0h40"/><path class="accent" stroke-dasharray="4 4" d="M60 54h50"/>${arrow}`,
    caption:
      'Dissect Delete removes just the dashed section between the two crossings.',
    steps: [
      [
        'Remove an object',
        'Use Select to choose one or more objects and press Delete. Check the selection before confirming if prompted.',
      ],
      [
        tools['line-delete'],
        'Click the outline segment you want to remove. For example, click one side of a rectangle to leave the other three sides.',
      ],
      [
        tools.dissect,
        'Find the intersections or nodes on either side of the unwanted section. Click between them. Zoom in first if two cuts are close together.',
      ],
      [
        tools['delete-fill'],
        'Click inside a coloured, patterned or gradient area to remove the fill while preserving the boundary.',
      ],
    ],
  },
  {
    title: 'Box Joint',
    icon: tools['generator-box'].icon,
    diagram: `<path d="M30 20h30v8h20v-8h30v25h8v18h-8v25H80v-8H60v8H30V63h-8V45h8zM130 20v25h8v18h-8v25" />${arrow}
    <path d="M226 33l46-20 60 18v46l-46 20-60-18zM226 33l60 18 46-20"/><path class="accent" d="M286 51v9l-7-2v10l7 2v9l-7-2v10l7 2v8"/>`,
    caption:
      'The tabs on one panel fit the recesses on its neighbour to form a corner.',
    steps: [
      [
        tools['generator-box'],
        'Choose an open box for five panels or a closed box for six. Enter the outside width, depth and height in millimetres.',
      ],
      [
        'Match your material',
        'Measure the sheet and enter Sheet thickness. Joint clearance adjusts the fit between fingers. Test the fit on a small sample of your material before making a full set.',
      ],
      [
        'Check and insert',
        'Use Guides to inspect the panel layout. Choose Insert paths to add the flat parts to your drawing. Check that the parts fit on the sheet before exporting.',
      ],
    ],
  },
  {
    title: 'Layers & 3D',
    icon: layers,
    diagram: `<path d="M24 64l61 26 61-26-61-26z"/><path class="accent" d="M24 40l61 26 61-26-61-26z"/>${arrow}
    <path d="M214 46l61 26 61-26-61-26zM214 46v14l61 26 61-26V46M275 72v14"/><ellipse class="accent" cx="275" cy="46" rx="15" ry="7"/>`,
    caption:
      'Separate reference artwork from cut outlines, then inspect the sheet and its openings in 3D.',
    steps: [
      [
        'Organise layers',
        'Open Layers. Keep reference images on a separate layer so you can hide them without hiding the outlines. Check layer visibility before export.',
      ],
      [
        'Prepare a closed outline',
        'Place the outer boundary and any inner holes on a visible Cut layer. Check that each loop is closed, especially where separate lines meet.',
      ],
      [
        '3D Visualiser',
        'Open the cube button. Choose the material and set the thickness to match your sheet. Check the preview for missing outlines or holes. If a part is missing, check its layer and endpoints.',
      ],
    ],
  },
  {
    title: 'Save & export',
    icon: file,
    diagram: `<rect x="24" y="33" width="108" height="42" rx="6"/><text x="78" y="59">Project</text><path class="guide" d="M132 54h43V22h45M175 54h45M175 54v32h45"/>
    <text x="273" y="27">SVG / PDF</text><text x="273" y="59">PNG</text><text x="273" y="91">DXF</text>`,
    caption:
      'Keep your editable project and export a separate copy for printing, sharing or cutting.',
    steps: [
      [
        'Save and reopen',
        'Open File and choose Save to keep the editable JSON project. Use Save As to make a separate version. Choose Open to continue working on a saved project.',
      ],
      [
        'Choose what to include',
        'Hide layers you want to leave out. Open Export and choose the format required by the destination application.',
      ],
      [
        'SVG, PDF or PNG',
        'Choose SVG for scalable artwork, PDF for a printable document or PNG for a pixel image with a transparent background. Hide raster images before exporting a PDF.',
      ],
      [
        'DXF',
        'Use DXF for outlines in millimetres. Hide layers containing images and gradients first. Pattern lines can become individual paths, so check the exported geometry and size in the receiving software.',
      ],
    ],
  },
  {
    title: 'Settings',
    icon: settings,
    diagram: `<path class="guide" d="M40 14v80M70 14v80M100 14v80M130 14v80M230 14v80M260 14v80M290 14v80M320 14v80M26 24h118M26 54h118M26 84h118M216 24h118M216 54h118M216 84h118"/>
    <path d="M40 84l52-54M230 84l60-60"/>${points([92, 30], [290, 24])}${arrow}`,
    caption: 'Grid snapping brings a nearby endpoint onto a grid intersection.',
    steps: [
      [
        'Grid',
        'Open the gear beside Help. In Grid, choose a spacing that suits the dimensions of your design.',
      ],
      [
        'Snapping',
        'Enable Snap to grid to align points with the grid. Enable Snap to objects to connect geometry to existing features. Turn snapping off for free placement.',
      ],
      [
        'Appearance and Accessibility',
        'Choose the editor theme and interface font in Appearance. In Accessibility, adjust the sizes of interface elements and switch on bold text if needed. These settings leave your artwork unchanged.',
      ],
    ],
  },
];
