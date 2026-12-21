// Defines the DOM-independent document and its reversible edits.
import { selectionBounds } from '../geometry/shape-geometry';
import { splineGeometry } from '../geometry/spline';
import type { RectangleBounds } from './rectangle';
import type { StrokeStyle } from './stroke-style';
import type { FillPattern } from './fill-pattern';
import type { FillGradient } from './fill-gradient';
import type { ArcEditGeometry } from '../geometry/arc-edit';
import { remainingLinePaths } from '../geometry/line-delete';
import {
  canClosePath,
  closePath,
  pendingEndpointConnections,
  openPathEndpoints,
} from '../geometry/close-path';
import {
  remainingDissectPaths,
  type DissectSection,
} from '../geometry/dissect';
import {
  wholePathSegment,
  remainingCurvedParts,
  type CurvedDissectSection,
} from '../geometry/curved-dissect';

export type { ArrayOptions } from '../geometry/array-pattern';
import { arrayOffsets, type ArrayOptions } from '../geometry/array-pattern';

/** Stable identifier for the current placeholder layer. */
export const DEFAULT_LAYER_ID = 'layer-1';

/** Layer operation labels are metadata until machine settings are implemented. */
export type LayerType = 'artwork' | 'cut' | 'engrave' | 'score';

/** New layers are artwork; omitted legacy types continue to mean Cut. */
export const DEFAULT_LAYER_TYPE: LayerType = 'artwork';
export const DEFAULT_LAYER_COLOR = '#303030';

/** Editable layer properties committed together as one history entry. */
export interface LayerProperties {
  readonly name: string;
  readonly type: LayerType;
  readonly color: string;
}

/** A document layer identified independently of its editable name. */
export interface DocumentLayer {
  readonly id: string;
  readonly name: string;
  /** Omitted flags mean visible and unlocked for older projects. */
  readonly visible?: boolean;
  readonly locked?: boolean;
  /** An omitted type represents Cut in legacy project data. */
  readonly type?: LayerType;
  readonly color?: string;
}

/** Resolves omitted legacy layer types without reinterpreting existing projects. */
export function layerType(layer: DocumentLayer): LayerType {
  return layer.type ?? 'cut';
}

/** Supported editable primitives share an exact affine frame in millimetres. */
export type ShapeType =
  | 'rectangle'
  | 'ellipse'
  | 'circle'
  | 'polygon'
  | 'star'
  | 'heart'
  | 'line'
  | 'polyline'
  | 'freehand'
  | 'arc'
  | 'text'
  | 'path'
  | 'fill-region'
  | 'image';

/** Immutable document point measured in millimetres. */
export interface DocumentPoint {
  readonly x: number;
  readonly y: number;
}

/** Original axis-aligned frame for an open path’s immutable vertices. */
export interface PolylineBasis {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A path anchor and its optional absolute cubic control points, in the path basis. */
export interface PathNode extends DocumentPoint {
  /** An outgoing elliptic segment uses out as its rational quadratic control (0 < weight < 1). */
  readonly weight?: number;
  readonly in?: DocumentPoint;
  readonly out?: DocumentPoint;
  /** Smooth and symmetric nodes keep their handles aligned during editing. */
  readonly kind?: 'smooth' | 'symmetric';
}

/** Checks that every weighted segment defines a finite ellipse with distinct tangents. */
export function validConicNodes(
  nodes: readonly PathNode[],
  closed: boolean,
): boolean {
  return nodes.every((a, i) => {
    if (a.weight === undefined) return true;
    const b = nodes[(i + 1) % nodes.length],
      c = a.out;
    if (
      !(a.weight > 0 && a.weight < 1) ||
      !c ||
      b.in ||
      (!closed && i === nodes.length - 1)
    )
      return false;
    const area = (c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x);
    return Number.isFinite(area) && area !== 0;
  });
}

/** An original open or closed engraving stroke in a text object's basis frame. */
export interface TextStrokePath {
  readonly nodes: readonly PathNode[];
  readonly closed: boolean;
}

/** A solid, patterned or gradient region constrained by referenced document outlines. */
export interface ShapeFill {
  readonly color: string;
  readonly opacity: number;
  readonly pattern?: FillPattern;
  readonly gradient?: FillGradient;
  readonly exclusions?: readonly string[];
  readonly inclusions?: readonly string[];
}

/** Embedded PNG and display adjustments; no external asset is required. */
export interface RasterImageData {
  readonly data: string;
  readonly opacity: number;
  readonly saturation: number;
}

/** Editable shape with stable identity and layer ownership. */
export interface RectangleObject extends RectangleBounds {
  readonly id: string;
  readonly layerId: string;
  readonly name: string;
  readonly type: ShapeType;
  readonly image?: RasterImageData;
  /** Optional visual outline; geometry and laser paths remain unchanged. */
  readonly stroke?: StrokeStyle;
  /** Number of polygon sides or star points. */
  readonly count?: number;
  /** Solid, patterned or gradient fill; null removes text's default fill. */
  readonly fill?: ShapeFill | null;
  /** Additional independently coloured regions bounded by the same outline. */
  readonly fillRegions?: readonly ShapeFill[];
  /** Original open-path vertices and their untransformed frame, in millimetres. */
  readonly vertices?: readonly DocumentPoint[];
  readonly basis?: PolylineBasis;
  /** Ellipse parameter angles in degrees; the signed sweep preserves direction. */
  readonly arcStart?: number;
  readonly arcSweep?: number;
  /** Editable path nodes and closure; arcs use closure for their straight chord. */
  readonly nodes?: readonly PathNode[];
  readonly closed?: boolean;
  /** Independent layout guide in the original text basis, measured in millimetres. */
  readonly textBaseline?: readonly DocumentPoint[];
  /** Placement along the text guide and perpendicular clearance, in original-frame millimetres. */
  readonly textGuidePosition?: TextGuidePosition;
  /** Original text and its closed glyph contours, in the immutable basis frame. */
  readonly text?: string;
  readonly fontSize?: number;
  readonly fontId?: string;
  readonly contours?: readonly (readonly PathNode[])[];
  readonly strokePaths?: readonly TextStrokePath[];
}

/** Signed distances in millimetres along the baseline and along its right-hand screen normal. */
export interface TextGuidePosition {
  readonly start: number;
  readonly gap: number;
}

/** Validated document data used to initialize a project without undo history. */
export interface DocumentSeed {
  readonly activeLayerId: string;
  readonly layers: readonly DocumentLayer[];
  readonly objects: readonly RectangleObject[];
}

/** Outcome of closing one path or connecting several open paths. */
export type ClosePathsResult =
  'closed' | 'connected' | 'already-connected' | 'unavailable';

/** A document on an unbounded coordinate plane measured in millimetres. */
export interface DesignDocument {
  insertGeneratedArtwork(
    artwork: import('./generated-artwork').GeneratedArtwork,
  ): void;
  readonly unit: 'mm';
  readonly activeLayerId: string;
  readonly layers: readonly DocumentLayer[];
  readonly objects: readonly RectangleObject[];
  addLayer(): string;
  setActiveLayer(id: string): void;
  renameLayer(id: string, name: string): void;
  updateLayerProperties(id: string, properties: LayerProperties): void;
  setLayerVisible(id: string, visible: boolean): void;
  setLayerLocked(id: string, locked: boolean): void;
  deleteLayer(id: string): void;
  moveObjectsToLayer(ids: readonly string[], layerId: string): boolean;
  moveLayer(
    id: string,
    targetId: string,
    placement: 'before' | 'after',
  ): boolean;
  moveObjectsInLayer(
    ids: readonly string[],
    targetId: string,
    placement: 'before' | 'after',
  ): boolean;
  isLayerVisible(id: string): boolean;
  canEditLayer(id: string): boolean;
  addRectangle(bounds: RectangleBounds): string;
  addSpline(points: readonly DocumentPoint[]): string | undefined;
  addPolyline(points: readonly DocumentPoint[]): string;
  addFreehand(points: readonly DocumentPoint[]): string;
  addArc(bounds: RectangleBounds, start: number, sweep: number): string;
  addText(
    bounds: RectangleBounds,
    text: string,
    fontSize: number,
    contours: readonly (readonly PathNode[])[],
    fontId?: string,
    strokePaths?: readonly TextStrokePath[],
  ): string;
  convertTextToPaths(ids: readonly string[]): readonly string[];
  closePaths(ids: readonly string[]): ClosePathsResult;
  updateArc(id: string, geometry: ArcEditGeometry, commit?: boolean): void;
  commitArc(id: string, before: ArcEditGeometry): void;
  addShape(type: ShapeType, bounds: RectangleBounds, count?: number): string;
  addImage(bounds: RectangleBounds, data: string): string;
  addFillRegion(
    bounds: RectangleBounds,
    contours: readonly (readonly PathNode[])[],
    fill: ShapeFill,
    layerId: string,
  ): string;
  createArray(
    ids: readonly string[],
    options: ArrayOptions,
  ): { ids: string[] } | { error: string };
  pasteObjects(items: readonly RectangleObject[], offsetMm: number): string[];
  updateShapeCount(id: string, count: number): void;
  updateObject(id: string, next: RectangleObject, commit?: boolean): void;
  replaceObjects(updates: readonly RectangleObject[]): void;
  splitObject(id: string, parts: readonly RectangleObject[]): boolean;
  commitObject(id: string, before: RectangleObject): void;
  updateRectangle(id: string, bounds: RectangleBounds, commit?: boolean): void;
  commitRectangle(id: string, before: RectangleBounds): void;
  removeObject(id: string): void;
  removeObjects(ids: readonly string[]): void;
  deleteLineSegment(id: string, segment: number | null): boolean;
  deleteDissectSection(section: DissectSection | CurvedDissectSection): boolean;
  updateRectangles(
    updates: readonly { id: string; bounds: RectangleBounds }[],
  ): void;
  commitRectangles(
    before: readonly { id: string; bounds: RectangleBounds }[],
  ): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  subscribe(listener: () => void): () => void;
  /** Observes completed document changes without transient drag previews. */
  subscribeCommitted(listener: () => void): () => void;
}

/** Creates a document from validated data, with fresh undo and redo history. */
export function createDocument(seed?: DocumentSeed): DesignDocument {
  const objects: RectangleObject[] =
    seed?.objects.map((object) => ({ ...object })) ?? [];
  const layers: DocumentLayer[] = seed?.layers.map((layer) => ({
    ...layer,
  })) ?? [{ id: DEFAULT_LAYER_ID, name: 'Layer 1', type: DEFAULT_LAYER_TYPE }];
  let activeLayerId = seed?.activeLayerId ?? DEFAULT_LAYER_ID;
  const listeners = new Set<() => void>();
  const committedListeners = new Set<() => void>();
  let committedChange = false;
  type Snapshot = {
    objects: RectangleObject[];
    layers: DocumentLayer[];
    activeLayerId: string;
  };
  const undoStack: Snapshot[] = [];
  const redoStack: Snapshot[] = [];
  let usedNames = new Set(objects.map((object) => object.name));
  const nextNumbers = new Map<ShapeType | 'spline', number>();
  /** Rebuilds the name index after removals or history restoration. */
  function resetNames(): void {
    usedNames = new Set(objects.map((object) => object.name));
    nextNumbers.clear();
  }
  /** Names shapes without colliding with existing or imported objects. */
  function nextShapeName(type: ShapeType | 'spline'): string {
    const label =
      type === 'freehand'
        ? 'Free hand'
        : type === 'fill-region'
          ? 'Fill'
          : type[0].toUpperCase() + type.slice(1);
    let number = nextNumbers.get(type) ?? 1;
    while (usedNames.has(`${label} ${number}`)) number++;
    const name = `${label} ${number}`;
    usedNames.add(name);
    nextNumbers.set(type, number + 1);
    return name;
  }
  /** Copies immutable object records for a history snapshot. */
  function snapshot(): Snapshot {
    return {
      // Records are immutable; sharing them keeps unchanged objects identifiable on undo.
      objects: objects.slice(),
      layers: layers.slice(),
      activeLayerId,
    };
  }
  /** Tests whether a layer can be seen. */
  function isLayerVisible(id: string): boolean {
    const layer = layers.find((item) => item.id === id);
    return !!layer && layer.visible !== false;
  }
  /** Only visible, unlocked layers accept geometry edits. */
  function canEditLayer(id: string): boolean {
    const layer = layers.find((item) => item.id === id);
    return !!layer && layer.visible !== false && layer.locked !== true;
  }
  /** Publishes a document or history change. */
  function notify(): void {
    listeners.forEach((listener) => listener());
    if (committedChange) {
      committedChange = false;
      committedListeners.forEach((listener) => listener());
    }
  }
  /** Records the prior state and invalidates any redo branch. */
  function record(before: Snapshot): void {
    committedChange = true;
    undoStack.push(before);
    redoStack.length = 0;
  }
  /** Checks that geometry is finite and has positive dimensions. */
  function valid(bounds: RectangleBounds, type: ShapeType): boolean {
    return (
      [
        bounds.x,
        bounds.y,
        bounds.width,
        bounds.height,
        bounds.rotation,
        bounds.shear ?? 0,
      ].every(Number.isFinite) &&
      bounds.width > 0 &&
      (type === 'line' ? bounds.height === 0 : bounds.height > 0)
    );
  }
  /** Rejects invalid path replacements without requiring node data for frame-only transforms. */
  function validPathObject(path: RectangleObject): boolean {
    return (
      path.type !== 'path' ||
      Boolean(
        path.nodes &&
        path.basis &&
        typeof path.closed === 'boolean' &&
        path.nodes.length >= 2 &&
        validConicNodes(path.nodes, path.closed) &&
        path.nodes.some(
          (node) => node.x !== path.nodes![0].x || node.y !== path.nodes![0].y,
        ) &&
        path.nodes.every(
          (node) =>
            (!node.kind ||
              node.kind === 'smooth' ||
              node.kind === 'symmetric') &&
            [node, node.in, node.out].every(
              (point) =>
                !point ||
                (Number.isFinite(point.x) && Number.isFinite(point.y)),
            ),
        ),
      )
    );
  }
  /** Records an open path as a single edit using its original millimetre points. */
  function addOpenPath(
    type: 'polyline' | 'freehand',
    points: readonly DocumentPoint[],
  ): string {
    if (!canEditLayer(activeLayerId))
      throw new Error('The active layer is hidden or locked');
    if (
      points.length < 2 ||
      !points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) ||
      !points.some((p) => p.x !== points[0].x || p.y !== points[0].y)
    )
      throw new Error('Invalid path geometry');
    let x = Infinity,
      y = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const point of points) {
      x = Math.min(x, point.x);
      y = Math.min(y, point.y);
      right = Math.max(right, point.x);
      bottom = Math.max(bottom, point.y);
    }
    // A nonzero basis permits affine transforms without adding width to the artwork.
    const width = right - x || 1,
      height = bottom - y || 1;
    if (![x, y, width, height].every(Number.isFinite))
      throw new Error('Invalid path geometry');
    record(snapshot());
    const id = crypto.randomUUID();
    objects.push({
      id,
      type,
      layerId: activeLayerId,
      name: nextShapeName(type),
      x,
      y,
      width,
      height,
      rotation: 0,
      basis: { x, y, width, height },
      vertices: points.map((p) => ({ x: p.x, y: p.y })),
    });
    notify();
    return id;
  }
  /** Copies each group with independent fill references and records the complete batch once. */
  function copyGroups(
    items: readonly RectangleObject[],
    offsets: readonly DocumentPoint[],
  ): string[] {
    if (
      !items.length ||
      !offsets.length ||
      items.some((item) => !canEditLayer(item.layerId)) ||
      offsets.some((offset) =>
        items.some(
          (item) =>
            !valid(
              { ...item, x: item.x + offset.x, y: item.y + offset.y },
              item.type,
            ),
        ),
      )
    )
      return [];
    const previous = snapshot();
    const ids: string[] = [];
    // Allocate a distinct ID per object. Ambiguous source IDs cannot safely
    // identify a copied boundary, so their links are not carried across.
    const sourceCounts = new Map<string, number>();
    for (const item of items)
      sourceCounts.set(item.id, (sourceCounts.get(item.id) ?? 0) + 1);
    for (const offset of offsets) {
      const newIds = items.map(() => crypto.randomUUID());
      const copiedIds = new Map<string, string>();
      items.forEach((item, index) => {
        if (sourceCounts.get(item.id) === 1)
          copiedIds.set(item.id, newIds[index]);
      });
      for (const [index, item] of items.entries()) {
        const id = newIds[index];
        ids.push(id);
        const fills = [
          ...(item.fill ? [item.fill] : []),
          ...(item.fillRegions ?? []),
        ].flatMap((fill) => {
          if (fill.inclusions?.some((reference) => !copiedIds.has(reference)))
            return [];
          return [
            {
              ...fill,
              ...(fill.inclusions
                ? {
                    inclusions: fill.inclusions.map((reference) =>
                      copiedIds.get(reference)!,
                    ),
                  }
                : {}),
              ...(fill.exclusions
                ? {
                    exclusions: fill.exclusions.flatMap((reference) =>
                      copiedIds.has(reference)
                        ? [copiedIds.get(reference)!]
                        : [],
                    ),
                  }
                : {}),
            },
          ];
        });
        const { fill: _fill, fillRegions: _fillRegions, ...outline } = item;
        objects.push({
          ...outline,
          ...(fills.length
            ? { fill: fills[0] }
            : item.type === 'text' && item.fill !== undefined
              ? { fill: null }
              : {}),
          ...(fills.length > 1 ? { fillRegions: fills.slice(1) } : {}),
          id,
          name: nextShapeName(item.type),
          x: item.x + offset.x,
          y: item.y + offset.y,
          ...(item.vertices
            ? { vertices: item.vertices.map((point) => ({ ...point })) }
            : {}),
          ...(item.basis ? { basis: { ...item.basis } } : {}),
        });
      }
    }
    record(previous);
    notify();
    return ids;
  }
  /** Restores a history snapshot while preserving the observable array. */
  function restore(state: Snapshot): void {
    objects.splice(0, objects.length, ...state.objects);
    layers.splice(0, layers.length, ...state.layers);
    activeLayerId = state.activeLayerId;
    resetNames();
    committedChange = true;
    notify();
  }
  return {
    unit: 'mm',
    get activeLayerId() {
      return activeLayerId;
    },
    layers,
    objects,
    /** Creates a topmost layer and makes it active as one undoable edit. */
    addLayer() {
      let number = 1;
      while (layers.some((layer) => layer.name === `Layer ${number}`)) number++;
      const id = crypto.randomUUID();
      record(snapshot());
      layers.unshift({ id, name: `Layer ${number}`, type: DEFAULT_LAYER_TYPE });
      activeLayerId = id;
      notify();
      return id;
    },
    /** Changes the active drawing layer without creating a history entry. */
    setActiveLayer(id) {
      if (id === activeLayerId || !layers.some((layer) => layer.id === id))
        return;
      activeLayerId = id;
      committedChange = true;
      notify();
    },
    /** Updates a layer name without changing its stable ID or object ownership. */
    renameLayer(id, name) {
      const index = layers.findIndex((layer) => layer.id === id);
      const trimmed = name.trim();
      if (index < 0 || !trimmed || layers[index].name === trimmed) return;
      record(snapshot());
      layers[index] = { ...layers[index], name: trimmed };
      notify();
    },
    /** Commits a layer's name, operation label and display colour atomically. */
    updateLayerProperties(id, properties) {
      const index = layers.findIndex((layer) => layer.id === id);
      const name = properties.name.trim();
      const color = properties.color.toLowerCase();
      if (
        index < 0 ||
        !name ||
        !['artwork', 'cut', 'engrave', 'score'].includes(properties.type) ||
        !/^#[0-9a-f]{6}$/.test(color)
      )
        return;
      const layer = layers[index];
      if (
        layer.name === name &&
        layerType(layer) === properties.type &&
        (layer.color ?? DEFAULT_LAYER_COLOR) === color
      )
        return;
      record(snapshot());
      const { type: _type, color: _color, ...rest } = layer;
      layers[index] = {
        ...rest,
        name,
        ...(properties.type === 'cut' ? {} : { type: properties.type }),
        ...(color === DEFAULT_LAYER_COLOR ? {} : { color }),
      };
      notify();
    },
    isLayerVisible,
    canEditLayer,
    /** Changes visibility as one undoable document edit. */
    setLayerVisible(id, visible) {
      const index = layers.findIndex((layer) => layer.id === id);
      if (index < 0 || (layers[index].visible !== false) === visible) return;
      record(snapshot());
      const { visible: _old, ...rest } = layers[index];
      layers[index] = visible ? rest : { ...rest, visible: false };
      notify();
    },
    /** Changes edit locking as one undoable document edit. */
    setLayerLocked(id, locked) {
      const index = layers.findIndex((layer) => layer.id === id);
      if (index < 0 || (layers[index].locked === true) === locked) return;
      record(snapshot());
      const { locked: _old, ...rest } = layers[index];
      layers[index] = locked ? { ...rest, locked: true } : rest;
      notify();
    },
    /** Deletes a layer and its artwork, replacing the last layer with a new empty one. */
    deleteLayer(id) {
      const index = layers.findIndex((layer) => layer.id === id);
      if (index < 0 || layers[index].locked === true) return;
      record(snapshot());
      layers.splice(index, 1);
      for (let i = objects.length - 1; i >= 0; i--)
        if (objects[i].layerId === id) objects.splice(i, 1);
      resetNames();
      if (!layers.length)
        layers.push({
          id: crypto.randomUUID(),
          name: 'Layer 1',
          type: DEFAULT_LAYER_TYPE,
        });
      if (activeLayerId === id) activeLayerId = layers[0].id;
      notify();
    },
    /** Moves editable objects together without changing their geometry or identity. */
    moveObjectsToLayer(ids, layerId) {
      if (!canEditLayer(layerId)) return false;
      const selected = new Set(ids);
      if (!selected.size) return false;
      const moving = objects.filter((object) => selected.has(object.id));
      if (
        moving.length !== selected.size ||
        moving.some((object) => !canEditLayer(object.layerId)) ||
        moving.every((object) => object.layerId === layerId)
      )
        return false;
      record(snapshot());
      for (let index = 0; index < objects.length; index++) {
        if (selected.has(objects[index].id))
          objects[index] = { ...objects[index], layerId };
      }
      notify();
      return true;
    },
    /** Reorders a layer in front-to-back order as a single undoable edit. */
    moveLayer(id, targetId, placement) {
      const source = layers.findIndex((layer) => layer.id === id);
      const target = layers.findIndex((layer) => layer.id === targetId);
      if (
        source < 0 ||
        target < 0 ||
        source === target ||
        layers[source].locked === true
      )
        return false;
      const next = layers.slice();
      const [moving] = next.splice(source, 1);
      const index = next.findIndex((layer) => layer.id === targetId);
      next.splice(index + (placement === 'after' ? 1 : 0), 0, moving);
      if (next.every((layer, index) => layer === layers[index])) return false;
      record(snapshot());
      layers.splice(0, layers.length, ...next);
      notify();
      return true;
    },
    /** Reorders same-layer objects in front-to-back UI order without changing their geometry. */
    moveObjectsInLayer(ids, targetId, placement) {
      const selected = new Set(ids);
      const target = objects.find((object) => object.id === targetId);
      if (
        !target ||
        !selected.size ||
        selected.has(targetId) ||
        !canEditLayer(target.layerId)
      )
        return false;
      const inLayer = objects
        .filter((object) => object.layerId === target.layerId)
        .reverse();
      const moving = inLayer.filter((object) => selected.has(object.id));
      if (moving.length !== selected.size) return false;
      const next = inLayer.filter((object) => !selected.has(object.id));
      const index = next.findIndex((object) => object.id === targetId);
      next.splice(index + (placement === 'after' ? 1 : 0), 0, ...moving);
      if (next.every((object, index) => object === inLayer[index]))
        return false;
      record(snapshot());
      const paintOrder = next.reverse();
      let offset = 0;
      for (let index = 0; index < objects.length; index++)
        if (objects[index].layerId === target.layerId)
          objects[index] = paintOrder[offset++];
      notify();
      return true;
    },
    /** Adds a rectangle as one undoable operation. */
    addRectangle(bounds) {
      return this.addShape('rectangle', bounds);
    },
    /** Commits an interpolated spline as one editable path and one history entry. */
    addSpline(points) {
      if (!canEditLayer(activeLayerId)) return;
      const geometry = splineGeometry(points);
      if (!geometry) return;
      const id = crypto.randomUUID();
      record(snapshot());
      objects.push({
        ...geometry,
        id,
        name: nextShapeName('spline'),
        layerId: activeLayerId,
      });
      notify();
      return id;
    },
    /** Adds one open polyline without rounding its document-space vertices. */
    addPolyline(points) {
      return addOpenPath('polyline', points);
    },
    /** Adds one freehand stroke without rounding or smoothing sampled vertices. */
    addFreehand(points) {
      return addOpenPath('freehand', points);
    },
    /** Adds one text object with its exact glyph outlines as a single history entry. */
    addText(bounds, text, fontSize, contours, fontId, strokePaths) {
      if (
        !canEditLayer(activeLayerId) ||
        !valid(bounds, 'text') ||
        !text.trim() ||
        !Number.isFinite(fontSize) ||
        fontSize <= 0 ||
        !contours.length
      )
        throw new Error('Invalid text geometry');
      record(snapshot());
      const id = crypto.randomUUID();
      objects.push({
        ...bounds,
        id,
        layerId: activeLayerId,
        name: nextShapeName('text'),
        type: 'text',
        text,
        fontSize,
        contours,
        ...(fontId ? { fontId } : {}),
        ...(strokePaths ? { strokePaths } : {}),
        basis: {
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
        },
      });
      notify();
      return id;
    },
    /** Replaces selected text with independent exact contours in one undoable edit. */
    convertTextToPaths(ids) {
      const selected = new Set(ids);
      const targets = objects.filter(
        (object) => selected.has(object.id) && object.type === 'text',
      );
      if (
        !targets.length ||
        targets.some((object) => !canEditLayer(object.layerId))
      )
        return [];
      const replacements = new Map<string, RectangleObject[]>();
      for (const object of targets) {
        const paths =
          object.strokePaths ??
          (object.contours ?? []).map((nodes) => ({ nodes, closed: true }));
        if (
          !object.basis ||
          !paths.length ||
          paths.some((path) => path.nodes.length < 2)
        )
          return [];
      }
      record(snapshot());
      for (const object of targets) {
        const paths =
          object.strokePaths ??
          (object.contours ?? []).map((nodes) => ({ nodes, closed: true }));
        replacements.set(
          object.id,
          paths.map((path) => ({
            id: crypto.randomUUID(),
            layerId: object.layerId,
            name: nextShapeName('path'),
            type: 'path',
            x: object.x,
            y: object.y,
            width: object.width,
            height: object.height,
            rotation: object.rotation,
            ...(object.shear === undefined ? {} : { shear: object.shear }),
            ...(object.mirrored ? { mirrored: true } : {}),
            basis: object.basis!,
            nodes: path.nodes,
            closed: path.closed,
          })),
        );
      }
      const nextSelection: string[] = [];
      for (let i = 0; i < objects.length; i++) {
        const replacement = replacements.get(objects[i].id);
        if (replacement) {
          objects.splice(i, 1, ...replacement);
          nextSelection.push(...replacement.map((item) => item.id));
          i += replacement.length - 1;
        } else if (selected.has(objects[i].id))
          nextSelection.push(objects[i].id);
      }
      resetNames();
      notify();
      return nextSelection;
    },
    /** Closes one path or connects selected paths by their nearest endpoints. */
    closePaths(ids) {
      const selected = new Set(ids);
      const targets = objects
        .map((object, index) => ({ object, index }))
        .filter(
          ({ object }) =>
            selected.has(object.id) &&
            canEditLayer(object.layerId) &&
            Boolean(openPathEndpoints(object)),
        );
      if (!targets.length) return 'unavailable';
      if (targets.length > 1) {
        const bridges = pendingEndpointConnections(
          targets.map(({ object }) => object),
          objects,
        );
        if (!bridges.length) return 'already-connected';
        record(snapshot());
        for (const [a, b] of bridges) {
          const x = Math.min(a.point.x, b.point.x),
            y = Math.min(a.point.y, b.point.y);
          const width = Math.abs(a.point.x - b.point.x) || 1,
            height = Math.abs(a.point.y - b.point.y) || 1;
          objects.push({
            id: crypto.randomUUID(),
            name: nextShapeName('polyline'),
            layerId: a.object.layerId,
            type: 'polyline',
            x,
            y,
            width,
            height,
            rotation: 0,
            basis: { x, y, width, height },
            vertices: [a.point, b.point],
          });
        }
        notify();
        return 'connected';
      }
      if (!canClosePath(targets[0].object)) return 'unavailable';
      record(snapshot());
      const { object, index } = targets[0];
      objects[index] = closePath(object);
      notify();
      return 'closed';
    },
    /** Adds an exact circular or affine-transformed elliptical arc as one edit. */
    addArc(bounds, start, sweep) {
      if (
        !canEditLayer(activeLayerId) ||
        !valid(bounds, 'arc') ||
        !Number.isFinite(start) ||
        !Number.isFinite(sweep) ||
        Math.abs(sweep) < 1e-10 ||
        Math.abs(sweep) >= 360
      )
        throw new Error('Invalid arc geometry');
      record(snapshot());
      const id = crypto.randomUUID();
      objects.push({
        ...bounds,
        id,
        layerId: activeLayerId,
        name: nextShapeName('arc'),
        type: 'arc',
        arcStart: start,
        arcSweep: sweep,
      });
      notify();
      return id;
    },
    /** Updates an arc's full frame and angles as one edit or a temporary preview. */
    updateArc(id, geometry, commit = true) {
      const index = objects.findIndex((object) => object.id === id);
      const old = objects[index];
      if (
        !old ||
        old.type !== 'arc' ||
        !canEditLayer(old.layerId) ||
        !valid(geometry, 'arc') ||
        !Number.isFinite(geometry.arcStart) ||
        !Number.isFinite(geometry.arcSweep) ||
        Math.abs(geometry.arcSweep) < 1e-10 ||
        Math.abs(geometry.arcSweep) >= 360
      )
        return;
      if (
        old.x === geometry.x &&
        old.y === geometry.y &&
        old.width === geometry.width &&
        old.height === geometry.height &&
        old.rotation === geometry.rotation &&
        (old.shear ?? 0) === (geometry.shear ?? 0) &&
        old.arcStart === geometry.arcStart &&
        old.arcSweep === geometry.arcSweep
      )
        return;
      if (commit) record(snapshot());
      objects[index] = { ...old, ...geometry };
      notify();
    },
    /** Commits one completed arc gesture against its original geometry. */
    commitArc(id, before) {
      const index = objects.findIndex((object) => object.id === id);
      const current = objects[index];
      if (!current || current.type !== 'arc') return;
      if (
        current.x === before.x &&
        current.y === before.y &&
        current.width === before.width &&
        current.height === before.height &&
        current.rotation === before.rotation &&
        (current.shear ?? 0) === (before.shear ?? 0) &&
        current.arcStart === before.arcStart &&
        current.arcSweep === before.arcSweep
      )
        return;
      const previous = snapshot();
      previous.objects[index] = { ...current, ...before };
      record(previous);
      notify();
    },
    /** Adds an editable primitive and records a single undoable operation. */
    addShape(type, bounds, count) {
      if (
        !canEditLayer(activeLayerId) ||
        type === 'polyline' ||
        type === 'freehand' ||
        type === 'arc' ||
        type === 'text' ||
        type === 'image' ||
        !valid(bounds, type) ||
        ((type === 'polygon' || type === 'star') &&
          (!Number.isInteger(count) || count! < 3 || count! > 64))
      )
        throw new Error('Invalid shape geometry');
      record(snapshot());
      const id = crypto.randomUUID();
      objects.push({
        ...bounds,
        id,
        layerId: this.activeLayerId,
        name: nextShapeName(type),
        type,
        ...(count === undefined ? {} : { count }),
      });
      notify();
      return id;
    },
    /** Adds an embedded image to the active layer as one undoable edit. */
    addImage(bounds, data) {
      if (
        !canEditLayer(activeLayerId) ||
        !valid(bounds, 'image') ||
        !data.startsWith('data:image/png;base64,')
      )
        throw new Error('Cannot insert this image on the active layer.');
      record(snapshot());
      const id = crypto.randomUUID();
      objects.push({
        ...bounds,
        id,
        layerId: activeLayerId,
        name: nextShapeName('image'),
        type: 'image',
        image: { data, opacity: 1, saturation: 1 },
      });
      notify();
      return id;
    },
    /** Adds an independent filled area without changing the outlines it came from. */
    addFillRegion(bounds, contours, fill, layerId) {
      if (
        !canEditLayer(layerId) ||
        !valid(bounds, 'fill-region') ||
        !contours.length ||
        contours.some((contour) => contour.length < 3)
      )
        throw new Error('Invalid fill region geometry');
      record(snapshot());
      const id = crypto.randomUUID();
      objects.push({
        ...bounds,
        id,
        layerId,
        name: nextShapeName('fill-region'),
        type: 'fill-region',
        basis: {
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
        },
        contours,
        fill: {
          color: fill.color,
          opacity: fill.opacity,
          ...(fill.pattern ? { pattern: { ...fill.pattern } } : {}),
          ...(fill.gradient ? { gradient: { ...fill.gradient } } : {}),
        },
      });
      notify();
      return id;
    },
    /** Preflights all contours and destinations, then records new artwork and layers together. */
    insertGeneratedArtwork({ objects: additions, layers: addedLayers }) {
      const destinations = new Set(
        layers
          .filter((layer) => canEditLayer(layer.id))
          .map((layer) => layer.id),
      );
      const ids = new Set([...layers, ...objects].map((item) => item.id));
      for (const layer of addedLayers) {
        if (ids.has(layer.id) || layer.locked || layer.visible === false)
          throw new Error('Invalid generated layer.');
        ids.add(layer.id);
        destinations.add(layer.id);
      }
      if (!additions.length) throw new Error('There are no paths to insert.');
      for (const item of additions) {
        if (
          ids.has(item.id) ||
          !destinations.has(item.layerId) ||
          !valid(item, item.type) ||
          !validPathObject(item)
        )
          throw new Error(
            'The generated artwork or its destination is invalid.',
          );
        ids.add(item.id);
      }
      record(snapshot());
      layers.unshift(...addedLayers);
      objects.push(...additions);
      notify();
    },
    pasteObjects(items, offsetMm) {
      return copyGroups(items, [{ x: offsetMm, y: offsetMm }]);
    },
    /** Repeats the selection on canvas axes from its original position, preserving each object's layer. */
    createArray(ids, options) {
      const selected = new Set(ids);
      const items = objects.filter((item) => selected.has(item.id));
      if (
        !items.length ||
        items.length !== selected.size ||
        items.some((item) => !canEditLayer(item.layerId))
      )
        return { error: 'Select objects on visible, unlocked layers.' };
      for (const item of items) {
        for (const fill of [item.fill, ...(item.fillRegions ?? [])]) {
          if (
            [...(fill?.inclusions ?? []), ...(fill?.exclusions ?? [])].some(
              (id) => !selected.has(id),
            )
          )
            return {
              error: 'Include the boundary objects used by the selected fills.',
            };
        }
      }
      const bounds = selectionBounds(items);
      const offsets = arrayOffsets(options, bounds, items.length);
      if ('error' in offsets) return offsets;
      const copies = copyGroups(items, offsets);
      return copies.length
        ? { ids: copies }
        : { error: 'The array exceeds the supported coordinate range.' };
    },
    /** Changes polygon sides or star points as one undoable edit. */
    updateShapeCount(id, count) {
      const index = objects.findIndex((object) => object.id === id);
      const object = objects[index];
      if (
        !object ||
        !canEditLayer(object.layerId) ||
        (object.type !== 'polygon' && object.type !== 'star') ||
        !Number.isInteger(count) ||
        count < 3 ||
        count > 64 ||
        object.count === count
      )
        return;
      record(snapshot());
      objects[index] = { ...object, count };
      notify();
    },
    /** Opens or splits one path as a single history entry, preserving its first ID. */
    splitObject(id, parts) {
      const index = objects.findIndex((item) => item.id === id);
      const source = objects[index];
      if (
        !source ||
        !canEditLayer(source.layerId) ||
        parts.length < 1 ||
        parts.length > 2 ||
        parts.some(
          (part) =>
            part.type !== 'path' ||
            part.closed !== false ||
            part.layerId !== source.layerId ||
            !valid(part, 'path') ||
            !validPathObject(part),
        )
      )
        return false;
      record(snapshot());
      const replacements = parts.map((part, position) => {
        // An open path cannot retain a filled region.
        const { fill: _fill, fillRegions: _regions, ...outline } = part;
        return {
          ...outline,
          id: position === 0 ? source.id : crypto.randomUUID(),
          name: position === 0 ? source.name : nextShapeName('path'),
        };
      });
      objects.splice(index, 1, ...replacements);
      resetNames();
      notify();
      return true;
    },
    /** Replaces a selection atomically so a flip is a single undoable edit. */
    replaceObjects(updates) {
      if (
        !updates.length ||
        new Set(updates.map((item) => item.id)).size !== updates.length
      )
        return;
      const byId = new Map(objects.map((object, index) => [object.id, index]));
      const indexes = updates.map((item) => byId.get(item.id) ?? -1);
      if (
        updates.some((next, i) => {
          const old = objects[indexes[i]];
          return (
            !old ||
            !canEditLayer(old.layerId) ||
            next.layerId !== old.layerId ||
            next.name !== old.name ||
            next.type !== old.type ||
            !valid(next, next.type) ||
            !validPathObject(next)
          );
        })
      )
        return;
      record(snapshot());
      updates.forEach((next, i) => {
        objects[indexes[i]] = next;
      });
      notify();
    },
    /** Replaces one object's editable geometry while retaining its identity and layer. */
    updateObject(id, next, commit = true) {
      const index = objects.findIndex((object) => object.id === id);
      const old = objects[index];
      if (
        !old ||
        !canEditLayer(old.layerId) ||
        next.id !== id ||
        next.layerId !== old.layerId ||
        next.name !== old.name ||
        !valid(next, next.type) ||
        !validPathObject(next)
      )
        return;
      if (commit) record(snapshot());
      objects[index] = next;
      notify();
    },
    /** Records a live node edit as one undoable replacement. */
    commitObject(id, before) {
      const index = objects.findIndex((object) => object.id === id);
      if (index < 0 || objects[index] === before) return;
      const previous = snapshot();
      previous.objects[index] = before;
      record(previous);
      notify();
    },
    /** Updates geometry, optionally leaving a drag preview outside history. */
    updateRectangle(id, bounds, commit = true) {
      const index = objects.findIndex((object) => object.id === id);
      if (
        index < 0 ||
        !canEditLayer(objects[index].layerId) ||
        !valid(bounds, objects[index].type)
      )
        return;
      const old = objects[index];
      if (
        old.x === bounds.x &&
        old.y === bounds.y &&
        old.width === bounds.width &&
        old.height === bounds.height &&
        old.rotation === bounds.rotation &&
        (old.shear ?? 0) === (bounds.shear ?? 0)
      )
        return;
      if (commit) record(snapshot());
      objects[index] = { ...old, ...bounds, shear: bounds.shear };
      notify();
    },
    /** Records a completed live drag using the geometry from its start. */
    commitRectangle(id, before) {
      const index = objects.findIndex((object) => object.id === id);
      if (index < 0) return;
      const current = objects[index];
      if (
        current.x === before.x &&
        current.y === before.y &&
        current.width === before.width &&
        current.height === before.height &&
        current.rotation === before.rotation &&
        (current.shear ?? 0) === (before.shear ?? 0)
      )
        return;
      const previous = snapshot();
      previous.objects[index] = { ...current, ...before, shear: before.shear };
      record(previous);
      notify();
    },
    /** Removes one object as an undoable operation. */
    removeObject(id) {
      this.removeObjects([id]);
    },
    /** Deletes one outline segment and replaces the remainder as exact open paths. */
    deleteLineSegment(id, segment) {
      const index = objects.findIndex((object) => object.id === id);
      const original = objects[index];
      if (!original || !canEditLayer(original.layerId)) return false;
      if (
        original.type === 'path' &&
        original.nodes?.some((node) => node.in || node.out)
      ) {
        if (segment === null) return false;
        const section = wholePathSegment(original, segment);
        return !!section && this.deleteDissectSection(section);
      }
      const paths = remainingLinePaths(original, segment);
      if (!paths) return false;
      const replacements: RectangleObject[] = [];
      for (const [part, points] of paths.entries()) {
        let x = Infinity,
          y = Infinity,
          right = -Infinity,
          bottom = -Infinity;
        for (const point of points) {
          x = Math.min(x, point.x);
          y = Math.min(y, point.y);
          right = Math.max(right, point.x);
          bottom = Math.max(bottom, point.y);
        }
        const width = right - x || 1,
          height = bottom - y || 1;
        if (![x, y, width, height].every(Number.isFinite)) return false;
        const type = original.type === 'freehand' ? 'freehand' : 'polyline';
        replacements.push({
          id: part === 0 ? original.id : crypto.randomUUID(),
          layerId: original.layerId,
          name: part === 0 ? original.name : nextShapeName(type),
          type,
          x,
          y,
          width,
          height,
          rotation: 0,
          ...(original.stroke ? { stroke: original.stroke } : {}),
          basis: { x, y, width, height },
          vertices: points.map((point) => ({ ...point })),
        });
      }
      record(snapshot());
      objects.splice(index, 1, ...replacements);
      resetNames();
      notify();
      return true;
    },
    /** Removes a bounded section from one editable outline as one history entry. */
    deleteDissectSection(section) {
      const index = objects.findIndex((object) => object === section.object);
      if (index < 0 || !canEditLayer(section.object.layerId)) return false;
      if (section.kind !== 'straight') {
        const before = snapshot();
        const replacements = remainingCurvedParts(section).map(
          (object, part) => {
            // Cutting the boundary opens the region, so its solid fill no longer applies.
            const {
              fill: _fill,
              fillRegions: _regions,
              ...openObject
            } = object;
            return {
              ...openObject,
              id: part === 0 ? section.object.id : crypto.randomUUID(),
              name:
                part === 0 ? section.object.name : nextShapeName(object.type),
            };
          },
        );
        record(before);
        objects.splice(index, 1, ...replacements);
        resetNames();
        notify();
        return true;
      }
      const paths = remainingDissectPaths(section);
      if (!paths) return false;
      const before = snapshot();
      const replacements: RectangleObject[] = paths.map((points, part) => {
        let x = Infinity,
          y = Infinity,
          right = -Infinity,
          bottom = -Infinity;
        for (const point of points) {
          x = Math.min(x, point.x);
          y = Math.min(y, point.y);
          right = Math.max(right, point.x);
          bottom = Math.max(bottom, point.y);
        }
        const width = right - x || 1,
          height = bottom - y || 1;
        const type =
          section.object.type === 'freehand' ? 'freehand' : 'polyline';
        return {
          id: part === 0 ? section.object.id : crypto.randomUUID(),
          layerId: section.object.layerId,
          name: part === 0 ? section.object.name : nextShapeName(type),
          type,
          x,
          y,
          width,
          height,
          rotation: 0,
          ...(section.object.stroke ? { stroke: section.object.stroke } : {}),
          basis: { x, y, width, height },
          vertices: points.map((point) => ({ ...point })),
        };
      });
      record(before);
      objects.splice(index, 1, ...replacements);
      resetNames();
      notify();
      return true;
    },
    /** Removes selected objects together as one undoable operation. */
    removeObjects(ids) {
      const selected = new Set(ids);
      if (
        !objects.some(
          (object) => selected.has(object.id) && canEditLayer(object.layerId),
        )
      )
        return;
      record(snapshot());
      for (let index = objects.length - 1; index >= 0; index--)
        if (
          selected.has(objects[index].id) &&
          canEditLayer(objects[index].layerId)
        )
          objects.splice(index, 1);
      resetNames();
      notify();
    },
    /** Applies live group movement without recording intermediate states. */
    updateRectangles(updates) {
      let changed = false;
      const indexes = new Map(
        objects.map((object, index) => [object.id, index]),
      );
      for (const { id, bounds } of updates) {
        const index = indexes.get(id) ?? -1;
        if (
          index < 0 ||
          !canEditLayer(objects[index].layerId) ||
          !valid(bounds, objects[index].type)
        )
          continue;
        const old = objects[index];
        if (
          old.x === bounds.x &&
          old.y === bounds.y &&
          old.width === bounds.width &&
          old.height === bounds.height &&
          old.rotation === bounds.rotation &&
          (old.shear ?? 0) === (bounds.shear ?? 0)
        )
          continue;
        objects[index] = { ...old, ...bounds, shear: bounds.shear };
        changed = true;
      }
      if (changed) notify();
    },
    /** Records one group movement using the geometries from its start. */
    commitRectangles(before) {
      const previous = snapshot();
      let changed = false;
      const indexes = new Map(
        objects.map((object, index) => [object.id, index]),
      );
      for (const { id, bounds } of before) {
        const index = indexes.get(id) ?? -1;
        if (index < 0) continue;
        const current = objects[index];
        if (
          current.x === bounds.x &&
          current.y === bounds.y &&
          current.width === bounds.width &&
          current.height === bounds.height &&
          current.rotation === bounds.rotation &&
          (current.shear ?? 0) === (bounds.shear ?? 0)
        )
          continue;
        previous.objects[index] = {
          ...current,
          ...bounds,
          shear: bounds.shear,
        };
        changed = true;
      }
      if (changed) {
        record(previous);
        notify();
      }
    },
    /** Restores the previous committed state. */
    undo() {
      const previous = undoStack.pop();
      if (previous) {
        redoStack.push(snapshot());
        restore(previous);
      }
    },
    /** Reapplies the last undone state. */
    redo() {
      const next = redoStack.pop();
      if (next) {
        undoStack.push(snapshot());
        restore(next);
      }
    },
    /** Reports whether undo is available. */
    canUndo: () => undoStack.length > 0,
    /** Reports whether redo is available. */
    canRedo: () => redoStack.length > 0,
    /** Observes document and history changes. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Subscribes to finished edits and changes to the active layer. */
    subscribeCommitted(listener) {
      committedListeners.add(listener);
      return () => committedListeners.delete(listener);
    },
  };
}

/** Returns objects from bottom layer to top layer, preserving order within each. */
export function objectsInPaintOrder(
  document: DesignDocument,
): RectangleObject[] {
  const grouped = new Map<string, RectangleObject[]>();
  for (const object of document.objects) {
    const group = grouped.get(object.layerId) ?? [];
    group.push(object);
    grouped.set(object.layerId, group);
  }
  return [...document.layers]
    .reverse()
    .flatMap((layer) => grouped.get(layer.id) ?? []);
}
