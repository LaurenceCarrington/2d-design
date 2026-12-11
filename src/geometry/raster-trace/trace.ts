// Adapts Vectora's pixel-space tracing to editable document paths.
import { traceBinaryImage, type TracePathCommand } from './auto-tracer';
import { traceCenterlines } from './centerline-tracer';
import { preprocessImageData } from './image-preprocess';
import type { PathNode, RectangleObject } from '../../document/document';
import { withEditablePath } from '../node-edit';

/** Trace settings use source pixels, except for the normalised fitting controls. */
export interface TraceSettings {
  threshold: number;
  brightness: number;
  contrast: number;
  despeckleSize: number;
  invert: boolean;
  simplifyTolerance: number;
  curveFitting: number;
  cornerSensitivity: number;
}
/** Supported line-based tracing workflows. */
export type TraceMode = 'outline' | 'centerline';
/** A trace contains pixel-space paths and a thresholded image for preview. */
export interface TraceResult {
  paths: { nodes: PathNode[]; closed: boolean }[];
  preview: ImageData;
  width: number;
  height: number;
}
/** Matches the defaults used by Vectora. */
export const DEFAULT_TRACE_SETTINGS: TraceSettings = {
  threshold: 128,
  brightness: 0,
  contrast: 0,
  despeckleSize: 8,
  invert: false,
  simplifyTolerance: 1.25,
  curveFitting: 0.65,
  cornerSensitivity: 0.55,
};

/** Converts fitted commands to native nodes, retaining cubic controls exactly. */
export function commandsToNodes(
  commands: readonly TracePathCommand[],
): PathNode[] {
  const nodes: {
    x: number;
    y: number;
    in?: { x: number; y: number };
    out?: { x: number; y: number };
  }[] = [];
  for (const command of commands) {
    if (command.type === 'close') continue;
    if (command.type === 'move') {
      nodes.push({ ...command.point });
      continue;
    }
    const last = nodes[nodes.length - 1];
    if (!last) throw new Error('Invalid traced path.');
    if (command.type === 'cubic') last.out = { ...command.control1 };
    const first = nodes[0];
    const closes = command.point.x === first.x && command.point.y === first.y;
    if (closes) {
      if (command.type === 'cubic') first.in = { ...command.control2 };
    } else
      nodes.push({
        ...command.point,
        ...(command.type === 'cubic' ? { in: { ...command.control2 } } : {}),
      });
  }
  return nodes;
}
/** Processes a decoded image using Vectora's original tracing algorithms. */
export function traceImage(
  source: ImageData,
  mode: TraceMode,
  settings: TraceSettings,
): TraceResult {
  const preprocessed = preprocessImageData(source, settings);
  const options = {
    ...settings,
    minimumPathArea: Math.max(2, settings.despeckleSize),
    maximumPaths: 5000,
  };
  const paths =
    mode === 'centerline'
      ? traceCenterlines(preprocessed.mask, source.width, source.height, {
          minimumPathLength: Math.max(2, settings.despeckleSize),
          simplifyTolerance: settings.simplifyTolerance,
          maximumPaths: 5000,
        }).paths.map((path) => ({
          nodes: path.points.map((point) => ({ ...point })),
          closed: false,
        }))
      : traceBinaryImage(
          preprocessed.mask,
          source.width,
          source.height,
          options,
        ).loops.map((loop) => ({
          nodes: commandsToNodes(loop.commands),
          closed: true,
        }));
  return {
    paths,
    preview: preprocessed.imageData,
    width: source.width,
    height: source.height,
  };
}
/** Places pixel-space curves in a millimetre frame centred at the requested point. */
export function tracedObjects(
  result: TraceResult,
  scale: number,
  centre: { x: number; y: number },
  layerId: string,
): RectangleObject[] {
  const origin = {
    x: centre.x - (result.width * scale) / 2,
    y: centre.y - (result.height * scale) / 2,
  };
  const convert = (p: { x: number; y: number }) => ({
    x: origin.x + p.x * scale,
    y: origin.y + p.y * scale,
  });
  const base: RectangleObject = {
    id: '',
    layerId,
    name: '',
    type: 'path',
    x: origin.x,
    y: origin.y,
    width: 1,
    height: 1,
    rotation: 0,
  };
  return result.paths
    .filter((path) => path.nodes.length >= 2)
    .map((path) =>
      withEditablePath(
        { ...base, id: crypto.randomUUID() },
        {
          closed: path.closed,
          nodes: path.nodes.map((n) => ({
            ...convert(n),
            ...(n.in ? { in: convert(n.in) } : {}),
            ...(n.out ? { out: convert(n.out) } : {}),
          })),
        },
      ),
    );
}
