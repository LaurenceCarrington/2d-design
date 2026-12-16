// Reference pages for editor controls and three worked projects with example dimensions in mm.
import keyboard from '@phosphor-icons/core/regular/keyboard.svg?raw';
import recovery from '@phosphor-icons/core/regular/database.svg?raw';
import trouble from '@phosphor-icons/core/regular/first-aid.svg?raw';
import colour from '@phosphor-icons/core/regular/eyedropper.svg?raw';
import ruler from '@phosphor-icons/core/regular/ruler.svg?raw';
import magnet from '@phosphor-icons/core/regular/magnet.svg?raw';
import layers from '@phosphor-icons/core/regular/stack.svg?raw';
import key from '@phosphor-icons/core/regular/key.svg?raw';
import sign from '@phosphor-icons/core/regular/signpost.svg?raw';
import box from '@phosphor-icons/core/regular/package.svg?raw';
import type { HelpTopic } from './help-topics';

export const shortcuts: HelpTopic = {
  title: 'Keyboard shortcuts',
  icon: keyboard,
  diagram:
    '<rect x="42" y="27" width="88" height="54" rx="9"/><text x="86" y="60">Ctrl</text><text x="160" y="60">or</text><rect x="190" y="27" width="128" height="54" rx="9"/><text x="254" y="60">Command</text>',
  caption:
    'Use the column for your computer. Give the canvas focus before using drawing shortcuts.',
  shortcuts: [
    ['Undo', 'Ctrl+Z', 'Cmd+Z'],
    ['Redo', 'Ctrl+Shift+Z or Ctrl+Y', 'Cmd+Shift+Z or Cmd+Y'],
    ['Copy selection', 'Ctrl+C', 'Cmd+C'],
    ['Paste', 'Ctrl+V', 'Cmd+V'],
    ['Delete selection or node', 'Delete or Backspace', 'Delete'],
    ['Cancel a drawing or dismiss a menu', 'Esc'],
    ['Pan the canvas or 3D view', 'Space + drag'],
    ['Add or remove objects and nodes', 'Shift + click'],
    ['Keep proportions while resizing', 'Shift + corner drag'],
    ['Rotate in 15° steps', 'Shift + rotate'],
    ['Draw a square or circle', 'Shift + drag Rectangle or Ellipse'],
    ['Line, Polyline or Spline points in 45° steps', 'Hold Shift'],
    ['Centre arc angle or Start–end arc sweep in 15° steps', 'Hold Shift'],
    ['Polygon sides or star points', '↑ or ↓ while dragging'],
    ['Finish Polyline, Spline or Text', 'Enter', 'Return'],
    ['New line in Text', 'Shift+Enter', 'Shift+Return'],
    ['Move focused object to adjacent layer', 'Alt+↑ or ↓', 'Option+↑ or ↓'],
    ['Confirm or cancel a layer name', 'Enter or Esc', 'Return or Esc'],
    ['Move through controls', 'Tab or Shift+Tab'],
    ['Browse tool search results', '↑ or ↓ then Enter', '↑ or ↓ then Return'],
    ['Open first Help match', 'Enter', 'Return'],
    ['Focus first Help result', '↓ in Search Help'],
    ['Change a preview angle', '← or → on the Help slider'],
    [
      'Change hue or saturation on the colour wheel',
      '← or → for hue, ↑ or ↓ for saturation',
    ],
    ['Move focused selection bar', 'Arrow keys, Shift for finer steps'],
    ['Move a focused panel handle', 'Arrow keys, Shift for larger steps'],
  ],
  steps: [
    [
      'When a shortcut types instead',
      'Click back on the drawing after editing a field. While typing, copy and paste act on text. Close the current menu before using a canvas shortcut.',
    ],
  ],
};
export const layerGuide: HelpTopic = {
  title: 'Layers',
  icon: layers,
  diagram:
    '<path d="M35 70l68 27 68-27M35 51l68 27 68-27"/><path class="accent" d="M35 36l68 27 68-27-68-27z"/><text x="252" y="31">Engrave</text><text x="252" y="58">Cut</text><text x="252" y="85">Artwork</text>',
  caption:
    'A sign can have a lettering layer, a cutting outline and a reference picture. Give each one a separate job.',
  steps: [
    [
      'Add and rename',
      'Open Layers and choose Add layer. Click a layer name to make it active. Click the active name to rename it, type a short description and press Enter. New shapes go on the active layer.',
    ],
    [
      'Choose a layer type',
      'Open the layer’s Properties, choose a colour and Layer type, then Confirm. Use Artwork for reference drawings, Cut for through cuts, Engrave for recessed details and Score for surface lines.',
    ],
    [
      'Show, hide and lock',
      'Use the eye to hide or show the layer. Lock a visible reference to keep it in view while tracing. Unlock it to edit again. Hidden layers are left out of exports.',
    ],
    [
      'Reorder layers',
      'Drag the layer name or use Bring forward and Send backward to change which artwork appears on top. This changes stacking order. Use Layer type to change its job.',
    ],
    [
      'Move objects between layers',
      'Expand a layer to see its objects. Shift-click to select several, then drag an object row onto another visible, unlocked layer. With an object row focused, Alt+↑ or Alt+↓ moves it to a neighbouring layer. Use Option on Mac.',
    ],
    [
      'Before deleting',
      'Deleting a layer removes its contents. Expand it first and move anything you need to keep. Hide it instead if you only want to check the drawing without it.',
    ],
  ],
};
export const picker: HelpTopic = {
  title: 'Colour picker',
  icon: colour,
  diagram:
    '<circle cx="61" cy="54" r="33" fill="#397ad4" stroke="none"/><circle cx="61" cy="54" r="5" stroke="white"/><text x="181" y="60">#397AD4</text><path d="M258 54h78"/><circle cx="297" cy="54" r="8" fill="#397ad4"/>',
  caption:
    'Try the same blue at full opacity and at 50% over another shape to see the difference.',
  steps: [
    [
      'Choose a hue',
      'Open Fill colour for the wheel. For a pattern or gradient click the colour swatch. Move around the wheel to change hue and towards the centre for less saturation.',
    ],
    [
      'Fine adjustments',
      'Focus the wheel and use ← or → for hue and ↑ or ↓ for saturation. Adjust Brightness to lighten or darken the colour. If every hue looks black, increase Brightness first.',
    ],
    [
      'Match a Hex value',
      'Enter six hexadecimal digits such as #397AD4 in Hex and press Enter. The # is optional. An invalid entry returns to the last valid colour.',
    ],
    [
      'Opacity',
      'At 100% the fill is solid. At 0% it is invisible. Use the opacity slider or the percentage field in the fill panel. Gradient opacity applies across both colours. Click inside a closed region to place the fill.',
    ],
  ],
};
export const snapGuide: HelpTopic = {
  title: 'Snapping',
  icon: magnet,
  diagram:
    '<path d="M24 54H136M80 20v68"/><circle cx="262" cy="54" r="36"/><path class="guide" d="M206 54h112M262 10v88"/><g class="solid"><circle cx="24" cy="54" r="5"/><circle cx="80" cy="54" r="5"/><circle cx="136" cy="54" r="5"/><circle cx="262" cy="54" r="5"/><circle cx="262" cy="18" r="5"/><circle cx="298" cy="54" r="5"/></g>',
  caption:
    'The marked points show two ends and a crossing on the left, and the centre and two quadrants on the right.',
  steps: [
    [
      'Grid or objects',
      'In Settings → Snapping, turn on Snap to grid for regular spacing or Snap to objects for geometry. Visible locked objects can still provide snap points. Choose the types you need. Begin a Line and move slowly towards a target to see the marker.',
    ],
    [
      'Endpoint and midpoint',
      'Endpoint finds ends and corners. Midpoint finds the halfway point on a straight segment or circular arc. Try starting a divider halfway along a rectangle edge.',
      'M12 28H108 M60 28V6 M12 22v12 M108 22v12',
    ],
    [
      'Centre and quadrant',
      'Centre finds the middle of a shape with a defined centre. Quadrant finds the left, right, top or bottom extreme on a circle or ellipse.',
      'M26 28a34 21 0 1 0 68 0a34 21 0 1 0-68 0M60 23v10m-5-5h10M94 24v8',
    ],
    [
      'Intersection and nearest',
      'Intersection finds crossings of straight segments and circular outlines. Nearest takes the closest point along one of those outlines. Use Intersection to join two crossing diagonals.',
      'M18 8l84 40M18 48l84-40',
    ],
    [
      'Perpendicular and tangent',
      'Place the first point of a line. Approach a straight segment for a right angle or a circular outline for a tangent that touches it at one point.',
      'M10 44h42M30 44V8M30 36h8v8M65 30a18 18 0 1 1 36 0a18 18 0 1 1-36 0M58 12h54',
    ],
    [
      'Extension and insertion point',
      'Extension projects a straight segment beyond its end. Insertion point targets the anchor of a supported object.',
      'M10 42L59 27 M68 24l6-2m7-2 6-2m7-2 6-2M105 12h10m-5-5v10',
    ],
    [
      'Snap radius (px)',
      'Increase the radius if targets are hard to catch. If the pointer keeps jumping to the wrong feature, zoom in, reduce the radius or switch off competing types. The radius is measured on screen, so zooming preserves actual drawing dimensions.',
    ],
  ],
};
export const recoveryGuide: HelpTopic = {
  title: 'Project recovery',
  icon: recovery,
  diagram:
    '<path d="M30 34H324"/><path class="accent" d="M146 34v46h90m-8-8 8 8-8 8"/><circle class="solid" cx="50" cy="34" r="6"/><circle class="solid" cx="146" cy="34" r="6"/><circle class="solid" cx="295" cy="34" r="6"/><text x="286" y="86">Copy</text>',
  caption:
    'Open a previous version as a separate copy. Your current project stays available.',
  steps: [
    [
      'Enable local recovery',
      'Choose Enable local recovery when prompted or open Settings → Recovery and turn on Local recovery. Completed edits are saved in this browser on this device.',
    ],
    [
      'Save frequency',
      'Choose Immediately, Every 10 seconds, Every 30 seconds, Every minute or Every 5 minutes. With a longer interval, edits after the last save may be lost if the browser closes unexpectedly.',
    ],
    [
      'Restore an earlier version',
      'In Recovery, choose the project and read Version history. Find the date and time you want, choose Open copy and inspect the drawing. Up to ten earlier versions are kept per workspace. Use File → Save As to keep the copy as JSON.',
    ],
    [
      'If history is missing',
      'Return to the same browser profile, device and site. Check Browser storage. Clearing site data can erase recovery files. Keep separate JSON backups for another device or browser.',
    ],
  ],
};
export const laserGuide: HelpTopic = {
  title: 'Preparing for laser cutting',
  icon: ruler,
  diagram:
    '<rect x="60" y="12" width="240" height="62"/><circle cx="85" cy="43" r="9"/><text x="194" y="49">STUDIO</text><path class="accent" d="M60 82v18m0-9h80m80 0h80m0-9v18"/><text x="180" y="97">120 mm</text>',
  caption:
    'Check a known dimension before export and measure the same edge again after import.',
  steps: [
    [
      '1. Check dimensions',
      'Select each part and verify its width and height in Properties. Work in millimetres. Check the size of openings and the space between them and the outer edge.',
    ],
    [
      '2. Inspect the paths',
      'Zoom in on joins. Use Node Editing to align ends and Close path to complete a loop. Look for duplicate outlines by expanding the layer. A doubled line can be processed twice. Keep intentional score lines open.',
    ],
    [
      '3. Separate operations',
      'Assign through outlines and holes to Cut, lettering to Engrave and shallow line details to Score. Hide reference layers. Open 3D Visualiser to inspect the shapes and holes at the intended sheet thickness.',
    ],
    [
      '4. Export and verify',
      'Save a JSON master. Export SVG for scalable artwork or DXF for compatible line geometry. Check dimensions, units and operation assignments in the destination software. A colour alone does not guarantee a specific operation.',
    ],
    [
      '5. Check the fit',
      'For interlocking parts, test one joint on a scrap of the same sheet. Account for the measured cut width (kerf) in your cutting software. Avoid applying the same compensation twice.',
    ],
  ],
};
export const troubleshooting: HelpTopic = {
  title: 'Troubleshooting',
  icon: trouble,
  diagram:
    '<path d="M46 25h34m20 0h34v58H46zM226 25h88v58h-88z"/><circle class="accent" cx="90" cy="25" r="15"/><path class="accent" d="M160 54h40m-8-8 8 8-8 8M258 54l9 9 17-19"/>',
  caption:
    'A tiny break in a boundary can stop a fill or make a part disappear in 3D.',
  steps: [
    [
      'A fill leaks or does nothing',
      'Hover inside the outline. Zoom in at corners, close gaps and check that the boundary layer is visible. For an invisible fill check Opacity. If the pattern stays unchanged, check that line width does not exceed spacing.',
    ],
    [
      'I cannot select or move an object',
      'Close any open menu, choose Select and click the outline. Check that the layer is shown and unlocked. For overlapping objects, expand the layer and select the object by its row.',
    ],
    [
      'A point keeps jumping',
      'Check both grid and object snapping. Disable Nearest when aiming at an exact endpoint, or reduce the snap radius and zoom in.',
    ],
    [
      'The 3D preview is empty',
      'Check for a visible closed Cut contour. Move reference pictures to Artwork. Trace raster images first and replace gradient engravings with supported solid or pattern fills.',
    ],
    [
      'Export fails or looks different',
      'Hide raster images for PDF and DXF. Hide gradients for DXF too. Inspect pattern lines after import. If a PNG is too large, lower the DPI. Confirm that the receiver uses millimetres.',
    ],
    [
      'A shortcut seems stuck',
      'Press Escape to dismiss an active menu. Leave the text field and refocus the canvas. Switch to Select to return to moving objects.',
    ],
  ],
};
export const tutorials: HelpTopic[] = [
  {
    title: 'Project · Keyring',
    icon: key,
    diagram:
      '<circle cx="78" cy="54" r="42"/><circle cx="78" cy="29" r="6"/><path class="guide" d="M78 6v96"/><path class="accent" d="M150 54h42m-8-8 8 8-8 8"/><circle cx="266" cy="54" r="42"/><circle cx="266" cy="29" r="6"/><text x="266" y="72" style="font-size:30px">A</text>',
    caption:
      'Make a 40 mm round keyring with a 6 mm hole and an engraved initial.',
    steps: [
      [
        '1. Make the blank',
        'Choose File → New. In Layers, open the active layer’s Properties and set the type to Cut. Draw a Circle. Select it and set its size to 40 × 40 mm in Properties.',
      ],
      [
        '2. Position the hole',
        'Draw another circle and set its diameter to 6 mm. Move it near the top, centred horizontally. Aim for its centre 8 mm below the outer top edge so 5 mm of material remains above the hole.',
      ],
      [
        '3. Add an initial',
        'Create a new Engrave layer. Choose Text, click below the hole, type a letter and press Enter. Choose Select, set Font size to 14 mm and centre the letter visually.',
      ],
      [
        '4. Check both loops',
        'Open 3D Visualiser. You should see one disc with an opening and a letter. If the centre is solid, check that both circles are on the visible Cut layer. Save As JSON and export an SVG.',
      ],
    ],
  },
  {
    title: 'Project · Engraved sign',
    icon: sign,
    diagram:
      '<rect x="32" y="13" width="296" height="82" rx="3"/><circle cx="52" cy="54" r="6"/><circle cx="308" cy="54" r="6"/><text x="180" y="60" style="font-size:24px">WORKSHOP</text><path class="accent" d="M98 72h164"/>',
    caption:
      'Use three layers for a sign with mounting holes, lettering and a scored underline.',
    steps: [
      [
        '1. Set the size',
        'Start a new project and set the first layer to Cut. Draw a Rectangle. Use Select → Properties to make it 180 mm wide and 50 mm high.',
      ],
      [
        '2. Add mounting holes',
        'Make a 6 mm circle at mid-height, 12 mm in from the left. Copy and paste it. Keep the same Y value and increase the original X value by 156 mm for the second hole.',
      ],
      [
        '3. Engrave the wording',
        'Add an Engrave layer and choose Text. Type WORKSHOP and press Enter. Select a font and try a 16 mm font size. Move the wording between the holes and check the clearance on both sides.',
      ],
      [
        '4. Score an underline',
        'Create a Score layer and use Line. Hold Shift as you drag horizontally below the letters. End the line well inside the outer border.',
      ],
      [
        '5. Review',
        'Toggle each layer to check its contents. Show all three, inspect the preview and save the project. After SVG export, check that only the border and two mounting holes are assigned to cut through.',
      ],
    ],
  },
  {
    title: 'Project · Finger-jointed box',
    icon: box,
    diagram:
      '<path d="M22 12h60v35H22zM94 12h60v35H94zM22 61h60v35H22zM94 61h24v35H94zM130 61h24v35h-24zM170 54h33m-8-8 8 8-8 8M220 33l45-21 70 20v42l-45 22-70-20zM220 33l70 21 45-22M290 54v42"/><path class="accent" d="M220 76l45-21 70 19m-70-19V12"/>',
    caption:
      'Five flat panels form an open tray. Pair the two long walls and the two short walls around the base.',
    steps: [
      [
        '1. Choose the profile',
        'Start a new drawing on a Cut layer. Open Generators → Box Joint and select the open five-panel profile. Try outside dimensions of 120 × 80 × 40 mm for width, depth and height.',
      ],
      [
        '2. Size the joints',
        'Enter the actual sheet thickness. For a 3 mm example, try 10 mm Target finger width, 0.1 mm Joint clearance and 8 mm Layout gap. These are example values. Check the fit on your own material.',
      ],
      [
        '3. Lay out the parts',
        'Turn on Guides and identify the base, front, back and sides. Choose Insert paths. Confirm all five panels fit your sheet and do not overlap. The preview shows flat parts.',
      ],
      [
        '4. Test the corner',
        'Save As JSON and export the flat paths. Test a matching pair of edges first. Increase clearance if the joint is too tight or reduce it if loose, then regenerate the set in a fresh drawing.',
      ],
      [
        '5. Assemble',
        'Lay the base flat. Match the bottom tabs of the front and back to the base. Bring the two side panels in so their fingers fill the alternating gaps. Check that the upper edges are level before fastening.',
      ],
    ],
  },
];
