// Defines line construction in document millimetres without SVG measurements.
import type { RectangleBounds } from '../document/rectangle';
import type { WorldPoint } from '../rendering/viewport';
import {
  rectangleCentre,
  rotatePoint,
  ROTATION_HANDLE_OFFSET,
} from './rectangle-transform';

/** Returns line endpoints, centre and rotation handle in document coordinates. */
export function lineSelectionHandles(
  line: RectangleBounds,
  scale: number,
): WorldPoint[] {
  const centre = rectangleCentre(line);
  return [
    rotatePoint({ x: line.x, y: line.y }, centre, line.rotation),
    rotatePoint({ x: line.x + line.width, y: line.y }, centre, line.rotation),
    centre,
    { x: centre.x, y: centre.y - ROTATION_HANDLE_OFFSET / scale },
  ];
}

/** Represents a segment as a horizontal, zero-height local primitive rotated about its centre. */
export function lineFromPoints(
  start: WorldPoint,
  end: WorldPoint,
  constrain: boolean,
): RectangleBounds {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  let angle = Math.atan2(dy, dx);
  if (constrain) angle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  const centre = {
    x: start.x + (Math.cos(angle) * length) / 2,
    y: start.y + (Math.sin(angle) * length) / 2,
  };
  return {
    x: centre.x - length / 2,
    y: centre.y,
    width: length,
    height: 0,
    rotation: (angle * 180) / Math.PI,
  };
}
