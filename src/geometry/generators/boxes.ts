// Extend the open finger-jointed body with matching dividers or laminated slide rails.
import { boxJoint, rectangleOutline } from './structural';
import { rect, circle, requireFit, type Parameters } from './profiles';

/** Half-depth slots alternate between the top and bottom of intersecting strips. */
export function compartmentBox(v: Parameters) {
  const { thickness: t, play, gap, columns, rows } = v;
  requireFit(rows * columns > 1, 'Choose two or more compartments.');
  const result = boxJoint('open-box', v);
  const w = v.width - 2 * t,
    d = v.depth - 2 * t,
    h = v.height - t - play;
  const cellW = (w - (columns - 1) * t) / columns,
    cellD = (d - (rows - 1) * t) / rows;
  requireFit(
    Math.min(cellW, cellD) > t + play && play < t,
    'Reduce the divider count or clearance to leave room between slots.',
  );
  // Pack strips into shelves beneath the box, reserving a full gap at each seam.
  const span = Math.max(
    2 * Math.max(v.width, v.depth) + gap,
    Math.sqrt(((rows - 1) * w + (columns - 1) * d) * (h + gap)),
  );
  let y = 2 * (v.height + gap) + v.depth + gap,
    x = 0;
  /** Leave half of the specified play at each wall and each side of the slot. */
  function strips(
    name: string,
    count: number,
    length: number,
    crossings: number,
    cell: number,
    top: boolean,
  ) {
    for (let i = 1; i < count; i++) {
      if (x + length > span) {
        x = 0;
        y += h + gap;
      }
      const cuts: [number, number, number, number][] = [];
      for (let j = 1; j < crossings; j++)
        cuts.push([
          x + j * (cell + t) - t - play,
          y + (top ? 0 : h / 2),
          t + play,
          h / 2,
        ]);
      result.parts.push({
        name: name + ' ' + i,
        contours: rectangleOutline([[x, y, length - play, h]], cuts),
      });
      x += length + gap;
    }
  }
  strips('Row divider', rows, w, columns, cellW, true);
  strips('Column divider', columns, d, rows, cellD, false);
  result.metrics['Panels'] = String(result.parts.length);
  result.metrics['Compartments'] = String(columns * rows);
  result.metrics['Cell size'] =
    cellW.toFixed(2) + ' × ' + cellD.toFixed(2) + ' mm';
  result.notes.push(
    'Join the divider strips with opposite slots facing each other. Lower the assembled grid into the tray.',
  );
  return result;
}

/** Rails sit on the walls. A bonded rear stop keeps the cover from passing through. */
export function slidingBox(v: Parameters) {
  const { width: w, depth: d, height: h, thickness: t, gap: g, play, pull } = v;
  const body = h - 2 * t;
  requireFit(
    play < t / 2 && pull < w - 4 * t && pull < d - 4 * t,
    'Reduce the slide clearance or finger hole, or enlarge the box.',
  );
  const result = boxJoint('open-box', { ...v, height: body });
  const y = 2 * (body + g) + d + g,
    lidW = w - 2 * t - play,
    lidD = d - t - play;
  result.parts.push({
    name: 'Sliding lid',
    contours: [
      rect(0, y, lidW, lidD),
      circle(pull / 2, lidW / 2, y + t + pull / 2),
    ],
  });
  let x = lidW + g;
  for (const side of ['Left', 'Right']) {
    result.parts.push(
      { name: side + ' spacer', contours: [rect(x, y, t, d)] },
      {
        name: side + ' retaining rail',
        contours: [rect(x + t + g, y, 2 * t, d)],
      },
    );
    x += 3 * t + 2 * g;
  }
  result.parts.push({
    name: 'Rear stop',
    contours: [rect(0, y + d + g, w - 2 * t, t)],
  });
  result.metrics['Outside size'] = w + ' × ' + d + ' × ' + h + ' mm';
  result.metrics['Lid'] = lidW.toFixed(2) + ' × ' + lidD.toFixed(2) + ' mm';
  result.metrics['Panels'] = String(result.parts.length);
  result.notes.push(
    'Glue spacers along the side walls and the stop between them at the back. Bond rails flush outside. Shim above the spacers for vertical running clearance before fitting the lid from the front.',
  );
  return result;
}
