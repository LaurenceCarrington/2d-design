// Holds the active editor tool independently of document geometry.

import {
  DEFAULT_FILL_GRADIENT,
  validFillGradient,
  type FillGradient,
} from '../document/fill-gradient';
import type { ShapeType, ShapeFill } from '../document/document';
import {
  DEFAULT_FILL_PATTERN,
  validFillPattern,
  type FillPattern,
} from '../document/fill-pattern';

/** Shapes users can draw; legacy heart objects remain supported in documents. */
export type DrawingShapeType = Exclude<
  ShapeType,
  'heart' | 'arc' | 'path' | 'text' | 'fill-region' | 'image'
>;
/** Arc workflows share one document primitive. */
export type ArcToolMode = 'arc-centre' | 'arc-three-point' | 'arc-endpoints';
export type MeasurementMode =
  | 'measure-hover'
  | 'measure-distance'
  | 'measure-horizontal'
  | 'measure-vertical'
  | 'measure-angle'
  | 'measure-radius'
  | 'measure-diameter'
  | 'measure-area';

export function isMeasurement(mode: ToolMode): mode is MeasurementMode {
  return mode?.startsWith('measure-') ?? false;
}

/** Implemented tool modes; null means no tool is active. */
export type ToolMode =
  | 'select'
  | 'node-edit'
  | 'click-contour'
  | 'spline'
  | 'line-delete'
  | 'delete-fill'
  | 'dissect'
  | 'text'
  | 'fill-colour'
  | 'fill-pattern'
  | 'fill-gradient'
  | DrawingShapeType
  | ArcToolMode
  | MeasurementMode
  | null;

/** Identifies paint tools which share the independent connected-region workflow. */
export function isPaintTool(
  mode: ToolMode,
): mode is 'fill-colour' | 'fill-pattern' | 'fill-gradient' {
  return (
    mode === 'fill-colour' ||
    mode === 'fill-pattern' ||
    mode === 'fill-gradient'
  );
}

/** Shared active-tool state and change notifications. */
export interface ToolState {
  getActive(): ToolMode;
  getFill(): { color: string; opacity: number };
  setFill(color: string, opacity: number): void;
  getPatternFill(): ShapeFill & { pattern: FillPattern };
  setPatternFill(fill: ShapeFill & { pattern: FillPattern }): void;
  getGradientFill(): ShapeFill & { gradient: FillGradient };
  setGradientFill(fill: ShapeFill & { gradient: FillGradient }): void;
  getShapeCount(type: 'polygon' | 'star'): number;
  setShapeCount(type: 'polygon' | 'star', count: number): void;
  setActive(mode: ToolMode): void;
  subscribe(listener: (mode: ToolMode) => void): () => void;
}

/** Creates tool state so each outgoing tool can clean up on a mode change. */
export function createToolState(): ToolState {
  let active: ToolMode = null;
  let fill = { color: '#f97316', opacity: 1 };
  let patternFill = {
    color: '#f97316',
    opacity: 1,
    pattern: DEFAULT_FILL_PATTERN,
  };
  let gradientFill = {
    color: '#f97316',
    opacity: 1,
    gradient: DEFAULT_FILL_GRADIENT,
  };
  const counts = { polygon: 6, star: 5 };
  const listeners = new Set<(mode: ToolMode) => void>();
  return {
    /** Returns the current mode. */
    getActive: () => active,
    /** Returns the colour and opacity used by the fill tool. */
    getFill: () => ({ ...fill }),
    /** Updates the fill tool's transient colour without changing document geometry. */
    setFill(color, opacity) {
      if (
        /^#[0-9a-f]{6}$/i.test(color) &&
        Number.isFinite(opacity) &&
        opacity >= 0 &&
        opacity <= 1
      )
        fill = { color: color.toLowerCase(), opacity };
    },
    /** Returns independent settings for pattern fill. */
    getPatternFill: () => ({
      ...patternFill,
      pattern: { ...patternFill.pattern },
    }),
    /** Accepts only valid, physically sized pattern settings. */
    setPatternFill(next) {
      if (
        /^#[0-9a-f]{6}$/i.test(next.color) &&
        Number.isFinite(next.opacity) &&
        next.opacity >= 0 &&
        next.opacity <= 1 &&
        validFillPattern(next.pattern)
      )
        patternFill = {
          color: next.color.toLowerCase(),
          opacity: next.opacity,
          pattern: { ...next.pattern },
        };
    },
    /** Returns independent settings for gradient fill. */
    getGradientFill: () => ({
      ...gradientFill,
      gradient: { ...gradientFill.gradient },
    }),
    /** Accepts a validated gradient and uniform opacity without altering other tools. */
    setGradientFill(next) {
      if (
        /^#[0-9a-f]{6}$/i.test(next.color) &&
        Number.isFinite(next.opacity) &&
        next.opacity >= 0 &&
        next.opacity <= 1 &&
        validFillGradient(next.gradient)
      )
        gradientFill = {
          color: next.color.toLowerCase(),
          opacity: next.opacity,
          gradient: {
            ...next.gradient,
            endColor: next.gradient.endColor.toLowerCase(),
          },
        };
    },
    /** Returns the sides or points for subsequent shapes. */
    getShapeCount: (type) => counts[type],
    /** Updates the number of sides or points within the supported range. */
    setShapeCount(type, count) {
      if (
        Number.isInteger(count) &&
        count >= 3 &&
        count <= 64 &&
        counts[type] !== count
      ) {
        counts[type] = count;
        listeners.forEach((listener) => listener(active));
      }
    },
    /** Publishes a changed mode once to its tool and UI observers. */
    setActive(mode) {
      if (mode === active) return;
      active = mode;
      listeners.forEach((listener) => listener(mode));
    },
    /** Subscribes to future mode changes and returns an unsubscribe function. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
