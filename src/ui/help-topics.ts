// Illustrated editor guides. Diagram coordinates belong only to the 360 × 108 viewBox.
import { generatorGuides } from './help-generators';
import type { Family } from '../geometry/generators/catalog';
import wand from '@phosphor-icons/core/regular/magic-wand.svg?raw';
import file from '@phosphor-icons/core/regular/file.svg?raw';
import cube from '@phosphor-icons/core/regular/cube.svg?raw';
import {
  shortcuts,
  layerGuide,
  picker,
  snapGuide,
  recoveryGuide,
  laserGuide,
  troubleshooting,
  tutorials,
} from './help-reference';
import start from '@phosphor-icons/core/regular/compass.svg?raw';
import settings from '@phosphor-icons/core/regular/gear.svg?raw';
import { TOOL_CATALOG as tools, type ToolDefinition } from './tool-catalog';

/** Tool references keep instructions in sync with the labels and icons in Search. */
export interface HelpTopic {
  title: string;
  icon: string;
  diagram: string | { family: Family };
  caption: string;
  steps: [
    subject: string | ToolDefinition,
    instructions: string,
    examplePath?: string,
  ][];
  shortcuts?: [action: string, windows: string, mac?: string][];
  tip?: string;
  resource?: { label: string; url: string };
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
    tip: 'Search Help for a tool name, a shortcut or a problem. Try “keyring”, “engraved sign” or “finger-jointed box” for a complete project.',
  },
  shortcuts,
  {
    title: 'AI project files',
    icon: wand,
    diagram: `<rect x="34" y="23" width="100" height="62" rx="9"/>
      <path class="guide" d="M49 41h67M49 54h45M49 67h55"/>${arrow}
      <rect x="222" y="28" width="104" height="52"/>
      <circle cx="235" cy="54" r="4"/>
      <path class="accent" d="M255 61l15-16 10 10 8-8 14 14z"/>`,
    caption:
      'Describe a tag in a chat, then open its editable outlines and engraving here.',
    resource: {
      label: 'Get the 2D Design skill on GitHub',
      url: 'https://github.com/LaurenceCarrington/2d-design-skill',
    },
    steps: [
      [
        'Set up your AI',
        'Follow the installation guide below in an agent that can run Node.js. For a simple drawing in a chat, attach CHAT.md instead. Only share project details you’re happy to send to that service.',
      ],
      [
        'Try a prompt',
        '“Make an 80 × 40 mm luggage tag with a 6 mm hole centred 10 mm from the left and 20 mm from the top. Engrave a mountain outline on a separate layer. Return a 2D Design JSON project.”',
      ],
      [
        'Open the result',
        'Download the project JSON. Choose File → Open and select it. Zoom out to see all the parts. The recipe is for the AI and the SVG is a preview.',
      ],
      [
        'Check the design',
        'Select each part and check its size in Properties. Inspect the Cut, Score and Engrave layers for overlaps. Save your edits with File → Save As.',
      ],
    ],
    tip: 'For fitted parts, give the AI your measured material thickness and sheet size. Check the joints with a test piece before cutting a full sheet.',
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
        'M8 10h104M8 28h22m9 0h22m9 0h22m9 0h11M8 46h2m10 0h2m10 0h2m10 0h2m10 0h2m10 0h2m10 0h2m10 0h2m10 0h2',
      ],
      [
        'Resize with handles',
        'Drag a corner handle to change both dimensions or a side handle for one dimension. Hold Shift while dragging a corner to keep proportions. For a precise size, enter Width and Height in Properties.',
        'M12 46V22h40v24zM12 46V8h68v38zM84 24l18-18m-12 0h12v12',
      ],
      [
        'Rotate',
        'Drag the rotation handle around the centre. Hold Shift to turn in 15° steps. To set a specific orientation, enter the angle in Rotation in Properties.',
        'M22 31l54-21 8 20-54 21zM92 9q20 10 12 33m-6-10 6 10 10-6',
      ],
      [
        'Contour',
        'Select a closed shape or Shift-click several, then choose Contour on the selection bar. Choose Outside or Inside and enter the distance in mm. The solid outlines preview the result against the dashed originals. Increase Path smoothing to soften uneven edges and corners. Keep it at 0% for the original offset. Each shape gets a separate contour on its own layer. Undo removes the whole batch.',
        'M6 5h44v46H6zM13 12h30v32H13zM91 5a23 23 0 1 0 .01 0zM91 12a16 16 0 1 0 .01 0z',
      ],
      [
        'Repeat with Array',
        'Select an object and choose Array. For Rectangular or Staggered rows set Columns, Rows and the horizontal and vertical gaps in mm. For Circular set Positions and Radius.',
        'M8 10h10v10H8zM30 10h10v10H30zM8 34h10v10H8zM30 34h10v10H30zM80 6h8v8h-8zM80 42h8v8h-8zM62 24h8v8h-8zM98 24h8v8h-8z',
      ],
    ],
    tip: 'If dragging moves only one part of a design, Shift-click the remaining outlines and fills before moving them together.',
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
      [
        tools['click-contour'],
        'Open Shapes → Contour. Set the offset, direction, corners and smoothing once. Hover over an object to preview the new outline, then click to create it on the same layer. Use Outside for open lines. Images use their rectangular frame. Each click has its own Undo. Press Escape to finish.',
      ],
    ],
    tip: 'Select a polygon or star and open Properties to change its sides or points after drawing.',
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
    tip: 'Hold Shift while drawing a Line to constrain its direction to 45° increments. Select the finished line and enter Length in Properties.',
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
    tip: 'Hold Shift when placing the last point of a Start–end arc to constrain the sweep to 15° steps. Use Properties for exact Arc radius, Start angle and Sweep values.',
  },
  {
    title: 'Dimension Tools',
    icon: tools['measure-distance'].icon,
    diagram: `<path d="M42 80V34H166V80ZM215 75L262 24L320 75"/><path class="accent" d="M42 20H166M42 14V26M166 14V26M246 42Q262 58 280 40"/>${points([42, 34], [166, 34], [215, 75], [262, 24], [320, 75])}`,
    caption:
      'Use the ruler on the left to check a size or angle. Measurements are temporary and stay out of artwork and exports.',
    steps: [
      [
        tools['measure-hover'],
        'Hover over a line or edge to highlight it in blue and read its length. Move inside a shape to see its size, area, perimeter and corner angles. Circles also show radius and diameter. Zoom in to separate crowded angle labels. Curved path measurements are approximate.',
      ],
      [
        'Take a measurement',
        'Click the first point, move to preview and click to finish. For two points you can also drag. Click again to start over, or press Escape to clear the result.',
      ],
      [
        tools['measure-distance'],
        'Measure straight-line distance between two points in any direction.',
      ],
      [
        tools['measure-horizontal'],
        'Measure only the difference in X. The dashed line projects the second point onto the first point’s horizontal axis.',
      ],
      [
        tools['measure-vertical'],
        'Measure only the difference in Y, even when the points are at different horizontal positions.',
      ],
      [
        tools['measure-angle'],
        'Choose a point on the first edge, the corner and a point on the other edge. The arc shows the smaller angle from 0° to 180°.',
      ],
      [
        tools['measure-radius'],
        'Measure from the centre to the rim. Check that the dashed circle follows the outline.',
      ],
      [
        tools['measure-diameter'],
        'Pick two opposite points on the rim. The dashed circle previews the diameter through their midpoint.',
      ],
      [
        tools['measure-area'],
        'Choose opposite corners of a box aligned with the canvas axes. The result is width times height in square millimetres.',
      ],
    ],
    tip: 'Enable Snap to objects in Settings → Snapping to pick exact endpoints and centres. Turn off Snap to grid for free placement.',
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
        'M8 42l52-28 52 28M56 10h8v8h-8zM60 25v14m-7-7h14',
      ],
      [
        'Control a bend',
        'Drag a curve handle to adjust the direction and depth of a bend. Make nodes smooth aligns the handles. Make nodes symmetric also matches their lengths.',
        'M8 40C35 40 32 17 60 17S86 40 112 40M33 17h54M57 14h6v6h-6z',
      ],
      [
        'Change a corner',
        'Select the corner and choose Fillet to round it or Chamfer to cut across it. Use a small value first so the change fits on both adjoining edges.',
        'M8 46V30Q8 10 28 10H48M72 46V30L92 10H112',
      ],
      [
        'Open or close a path',
        'Use Split path at a selected node to break the outline. To join the ends of an open path, switch to Select and choose Close path on the selection bar.',
        'M24 12H8v32h38V12H32M72 12h40v32H72zM52 28h14l-6-6m6 6-6 6',
      ],
      [
        'Make nodes corner',
        'Select a curved join and choose Make nodes corner. Adjust each handle independently for a sharp change of direction.',
        'M8 46Q42 50 60 9Q78 50 112 46',
      ],
      [
        'Straighten selected segments',
        'Select the nodes at both ends of a curved segment. Choose Straighten selected segments to replace the bend with a direct line.',
        'M6 40Q28-12 50 40M69 40h44',
      ],
      [
        'Reverse path direction',
        'Choose Reverse path direction to swap the start and end while keeping the same outline. This changes the order in which the path is followed.',
        'M10 16h100l-9-8m9 8-9 8M110 40H10l9-8m-9 8 9 8',
      ],
      [
        'Select all nodes',
        'With the outline active, choose Select all nodes. Drag a selected node to move the set. Check how many points are selected before pressing Delete.',
        'M20 12H100V44H20zM16 8h8v8h-8zM96 8h8v8h-8zM16 40h8v8h-8zM96 40h8v8h-8z',
      ],
    ],
    tip: 'If a command is unavailable, check which nodes are selected and whether you have selected a corner or both ends of a segment.',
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
        'M35 46L55 8h10l20 38H73l-4-9H51l-4 9zM56 28l4-9 4 9zM52 5h6v6h-6zM82 43h6v6h-6z',
      ],
    ],
    tip: 'If Text along a path is missing, clear the selection and select just one text object and one guide.',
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
        'Choose an image from your device to open the tracing window. Click the source preview or drop another image onto it to replace it. Compare Original and Binary to check which details the trace will keep. Adjust the threshold if details disappear or join together.',
      ],
      [
        'Choose a tracing method',
        'Use Outline for the boundary of a filled silhouette. Use Centre line for a single path down the middle of a drawn stroke.',
        'M12 42Q28-12 44 42l-6 3Q28 6 18 45zM75 44Q91-10 107 44',
      ],
      [
        'Check the dimensions',
        'Set Insertion scale in millimetres per pixel. Check Output size, then choose Add to canvas. Zoom in and use Node Editing to tidy the paths.',
      ],
      [
        'Adjust a placed image',
        'Select the picture and open Properties. Lower Opacity to trace over it. Move Colour towards black and white to reduce saturation, or back towards full colour to restore it.',
      ],
      [
        'Separate foreground and background',
        'In Raster to Vector, adjust Brightness and Contrast before fine-tuning Threshold. Use Invert colours for light marks on a dark background. Raise Noise reduction gradually to remove flecks without losing small details.',
      ],
      [
        'Refine the paths',
        'Increase Path simplification to reduce unnecessary points. Adjust Curve fitting for smooth bends and Corner sensitivity for sharper changes. Compare the preview after each adjustment. If a small feature disappears, reduce simplification or noise reduction.',
      ],
    ],
    tip: 'Use a short test trace before refining the settings. Compare small openings and sharp corners in the vector preview against the original.',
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
        'M22 10H8v36h42V10H35M72 10h40v36H72zM84 28l6 6 11-13',
      ],
      [
        tools['fill-colour'],
        'Choose a colour on the wheel, adjust brightness and opacity, then click inside the region.',
      ],
      [
        tools['fill-pattern'],
        'Choose a pattern and set the line colour and opacity. Turn on Background to choose a second colour and its opacity, or leave it off for transparency. Increase spacing for a more open pattern, rotate it with Angle and adjust the line width. Click inside the outline to apply it.',
      ],
      [
        tools['fill-gradient'],
        'Pick the start and end colours. Choose Linear for a transition across the shape or Radial for colour spreading out from the centre. Linear angles run clockwise from 0° (right) through 90° (down), 180° (left) and 270° (up). Try the slider below to preview any direction without changing your drawing. Click inside the region.',
      ],
      [
        tools['delete-fill'],
        'Click the filled area to clear it and keep its outline. You can then apply another fill.',
      ],
    ],
    tip: 'Line width must be no larger than spacing. In a radial gradient the colour spreads out from the centre, so the Angle field is disabled.',
  },
  picker,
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
        'M15 8h90v40H15zM44 14l32 28M44 42l32-28',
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
    tip: 'A gap left after removing a segment can prevent a fill. Undo with Ctrl+Z or Command+Z if you meant to remove only the colour.',
  },
  {
    title: 'Generators',
    icon: wand,
    diagram:
      '<rect x="18" y="16" width="90" height="76"/><path d="M28 30h40m8 0h22M28 45h22m8 0h40M28 60h40m8 0h22M28 75h22m8 0h40M136 20h88v68h-88zM140 24h35l-8 28-27 10zM180 24h40v22l-25 14-23-8zM140 67l29-11 25 9 8 19h-62zM220 52v32h-13l-8-20z"/><circle cx="295" cy="54" r="40"/><circle cx="295" cy="54" r="5"/><path class="accent" d="M295 20v10m0 48v10m-34-34h10m48 0h10"/>',
    caption:
      'Use Generators or Search to choose a design. Change dimensions in millimetres and check the live preview before inserting.',
    steps: [
      [
        'Using the workbench',
        'Select a visible, unlocked layer. Choose a profile where available. Guides show construction details only. Reset parameters restores defaults. Insert paths places the design at the centre of the view. Undo removes the entire insertion.',
      ],
      [
        tools['generator-box'],
        'Choose a five-panel open box or a six-panel closed box. Set the outside dimensions, material thickness and fit before inserting the flat panels.',
      ],
      [
        tools['generator-hinge'],
        'Choose staggered, paired or chevron slots. Set the border, cut length, uncut bridge length and row spacing. At 100% flexibility the row pitch equals the spacing. Higher values pack rows closer together. Test a sample before committing to a bend.',
      ],
      [
        tools['generator-gear'],
        'Choose the number of teeth and module. Enter a bore diameter or zero for a solid centre. For a pair, match the module and add the pitch diameters, then halve the result for the shaft spacing.',
      ],
      [
        tools['generator-kerf'],
        'Cut the frame and strips with compensation disabled. Push all strips to one side inside the frame. Divide the gap by the strip count plus one. For ten strips, a 1.65 mm gap means a 0.15 mm kerf.',
      ],
      [
        tools['generator-compartment'],
        'Set the outside dimensions and sheet thickness as for Box Joint. Choose rows and columns. Test the divider clearance, then interlock the strips at their half-depth slots and lower the grid into the tray.',
      ],
      [
        tools['generator-jigsaw'],
        'Choose rows and columns. Tab depth is a percentage of the shorter piece dimension. Change Random seed for another arrangement. Keep the outside rectangle and each shared seam together.',
      ],
      [
        tools['generator-qr'],
        'Enter text or a URL. Select medium or high error correction and check module size. Use filled SVG artwork on a light background. Leave four clear modules around the code and try scanning a full-size sample.',
      ],
      [
        tools['generator-voronoi'],
        'Set the frame border and the web between openings. Change the seed to rearrange cells. If the design is too dense, reduce the count or enlarge the panel.',
      ],
      [
        tools['generator-thickness'],
        'Choose a nominal thickness, slot count and increment. Cut the comb and try the material in each slot from the notched end. Use the first slot width plus one increment for each step to the right.',
      ],
      [
        tools['generator-clock'],
        'Set the face diameter, centre hole and mark length. Choose hour marks alone or add numerals and minute ticks. Move open lines to Score and leave the circles on Cut.',
      ],
      [
        tools['generator-sliding'],
        'Measure the sheet and set slide clearance separately from joint clearance. Fit the five body panels. Bond narrow spacers above the side walls, then add the rear stop and wider retaining rails. Allow vertical play and slide the lid in from the front.',
      ],
    ],
    tip: 'See Box Joint for finger spacing, panel layout and assembly. Move artwork to the correct operation layers before previewing fabrication.',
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
      [
        'Target finger width',
        'The generator adjusts finger widths to divide each edge evenly. If it reports too many fingers or disconnected parts, increase the target width.',
        'M6 40h18V20h18v20h18V20h18v20h18V20h18',
      ],
      [
        'Joint clearance',
        'Increasing clearance widens the recess around each finger. Compare the close fit on the left with extra space on the right. Start with a small sample and measure the fit.',
        'M6 45h11V21h20v24h13M20 8v33h14V8M66 45h7V21h30v24h11M81 8v33h14V8',
      ],
      [
        'Assembly order',
        'Use the base as a reference. Match opposing walls in pairs. Fit the long walls to the base, then slot in the short walls. Add the top last for a closed box. See Project · Finger-jointed box for an example.',
        'M10 30l48 20 48-20-48-20zM10 30V9l48 20 48-20v21M58 29v21',
      ],
    ],
    tip: 'A larger Layout gap separates the flat parts on the sheet. It has no effect on how tightly the assembled parts fit.',
  },
  ...generatorGuides,
  layerGuide,
  {
    title: '3D Visualiser',
    icon: cube,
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
      [
        'Orbit, pan and zoom',
        'Drag to orbit the model. Hold Space while dragging to pan, or drag with the middle or right mouse button. Scroll to zoom. Use Reset camera to find the model again.',
        'M32 28a28 21 0 1 0 56 0a28 21 0 1 0-56 0M15 28a45 9 0 1 0 90 0a45 9 0 1 0-90 0M54 31l8 6-8 6',
      ],
      [
        'Choose a view',
        'Top view checks the layout and openings. Front view and Right view show the sheet edge. Isometric view shows the surface and thickness together.',
        'M6 12h25v30H6zM43 24h27v8H43zM78 23l18-10 18 10-18 10zM78 23v9l18 10 18-10v-9M96 33v9',
      ],
      [
        'Set the material',
        'Choose a category and swatch or add a custom material from an image. Adjust Colour, Roughness, Metallic, Brightness and Transparency to compare finishes.',
      ],
      [
        'Preview the engraving',
        'Set Thickness to the sheet thickness and Engrave depth to a smaller value. Orbit to a low angle to inspect recesses. These preview values do not configure the cutting machine.',
        'M10 16h34v10h32V16h34v26H10z',
      ],
    ],
    tip: 'Reset camera restores the view. Reset in the material controls restores the finish. Neither changes the flat paths.',
  },
  laserGuide,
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
      [
        'PNG resolution',
        'Set Resolution (DPI) from 1 to 2400. The default is 300. At 300 DPI a 25.4 mm square spans 300 pixels. Doubling DPI doubles both pixel dimensions and roughly quadruples the pixel count.',
      ],
      [
        'Check compatibility',
        'SVG can include embedded pictures and gradients. PDF keeps physical page size and vector gradients but requires raster layers to be hidden. PNG flattens the artwork into pixels. Check the imported dimensions and paths in the destination program.',
      ],
    ],
    tip: 'Use File → Open for editable 2D Design JSON. Older Vectora projects need conversion. Keep the JSON master even when you share only an export.',
  },
  recoveryGuide,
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
        'Guides',
        'Set Width and Height in millimetres to match your laser bed, then turn on Show work area. The dashed edge starts at (0, 0). Shading marks the outside without blocking drawing or cropping exports. Choose Fit work area to view to see the whole boundary again.',
      ],
      [
        'Appearance and Accessibility',
        'Choose the editor theme and interface font in Appearance. In Accessibility, adjust the sizes of interface elements and switch on bold text if needed. These settings leave your artwork unchanged.',
      ],
      [
        'Grid styles',
        'Choose Lines, Dots, Crosses, Diagonal, Isometric, Triangular or Hexagonal. Choose None to hide the grid. With 2 mm Grid spacing and a Major interval of 5, every fifth step marks 10 mm.',
        'M10 8V48M25 8V48M40 8V48M5 14h40M5 28h40M5 42h40M65 42l12-22 12 22 12-22 12 22H65M77 20h24',
      ],
      [
        'Custom themes',
        'Under Appearance choose Light, Dark or System. In Custom, choose Create theme and give it a name. Edit the Light palette and Dark palette using swatches or hex values. Check text and selected buttons in the preview, then choose Save theme. Select the saved theme to apply it or use Edit to adjust it.',
      ],
      [
        'Text scale and Bold text',
        'In Accessibility, use Text scale for labels and menu copy. Switch on Bold text for heavier lettering. Interface scales range from 75% to 150% in 5% steps.',
      ],
      [
        'Icon scale',
        'Increase Icon scale for clearer tool symbols. If the symbols feel crowded, increase Menu and button scale too.',
      ],
      [
        'Menu and button scale',
        'Adjust this separately to enlarge controls and increase the area you can click. Change the interface font at the bottom of Appearance.',
      ],
    ],
    tip: 'Try changing one slider at a time. Return it to 100% for its original size. The interface font and Bold text leave drawing text untouched.',
  },
  snapGuide,
  troubleshooting,
  ...tutorials,
];
