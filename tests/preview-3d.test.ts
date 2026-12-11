// Verifies physical preview geometry, nested cuts, grooves and bounded curve flattening.
import { beforeAll, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createDocument } from '../src/document/document';
import { lineFromPoints } from '../src/geometry/line-geometry';
import { shapeWorldPoint } from '../src/geometry/shape-geometry';
import {
  previewContour,
  previewContours,
} from '../src/geometry/preview-contours';
import { createClipperPreviewGeometry } from '../src/geometry/preview-clipper';
import type {
  PreviewGeometryBackend,
  PreviewRegion,
} from '../src/geometry/preview-solid';
import type { WorldPoint } from '../src/rendering/viewport';
import { serializeProject } from '../src/io/project-json';

const require = createRequire(import.meta.url);
let geometry: PreviewGeometryBackend;
beforeAll(async () => {
  const factory = require('clipper2-wasm');
  const wasm = readFileSync(
    require.resolve('clipper2-wasm/dist/umd/clipper2z.wasm'),
  );
  geometry = createClipperPreviewGeometry(await factory({ wasmBinary: wasm }));
});

/** Tests a point against a polygon with a standard even-odd ray. */
function inside(points: readonly WorldPoint[], point: WorldPoint): boolean {
  let result = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j];
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    )
      result = !result;
  }
  return result;
}
/** Reports whether a sheet-local point is solid in a cross-section. */
function contains(
  regions: readonly PreviewRegion[],
  point: WorldPoint,
): boolean {
  return regions.some(
    (region) =>
      inside(region.outline, point) &&
      !region.holes.some((hole) => inside(hole, point)),
  );
}

/** Creates a document with an explicit Cut layer for fabrication tests. */
function createCutDocument() {
  const doc = createDocument();
  doc.updateLayerProperties(doc.activeLayerId, {
    name: 'Layer 1',
    type: 'cut',
    color: '#303030',
  });
  return doc;
}

describe('3D preview geometry', () => {
  it('previews a loop assembled from closed-path connections without changing artwork', () => {
    const doc = createCutDocument();
    const first = doc.addPolyline([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
    const second = doc.addPolyline([
      { x: 0, y: 1 },
      { x: 0, y: 10 },
      { x: 10, y: 11 },
    ]);
    doc.closePaths([first, second]);
    expect(doc.objects).toHaveLength(4);
    const before = serializeProject(doc, 'Connected');
    const solid = geometry.build(previewContours(doc));
    expect(solid.slices[0].regions).toHaveLength(1);
    expect(contains(solid.slices[0].regions, { x: 15, y: 15 })).toBe(true);
    expect(serializeProject(doc, 'Connected')).toBe(before);
  });
  it('handles old sub-precision connectors only when they are redundant in a loop', () => {
    const doc = createCutDocument();
    doc.addPolyline([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
    doc.addPolyline([
      { x: 0, y: 0.0000001 },
      { x: 0, y: 10 },
      { x: 10, y: 10.0000001 },
    ]);
    doc.addPolyline([
      { x: 0, y: 0 },
      { x: 0, y: 0.0000001 },
    ]);
    doc.addPolyline([
      { x: 10, y: 10 },
      { x: 10, y: 10.0000001 },
    ]);
    const before = serializeProject(doc, 'Previous closure');
    const solid = geometry.build(previewContours(doc));
    expect(solid.slices[0].regions).toHaveLength(1);
    expect(serializeProject(doc, 'Previous closure')).toBe(before);
    const isolated = createCutDocument();
    isolated.addRectangle({ x: 0, y: 0, width: 10, height: 10, rotation: 0 });
    isolated.addPolyline([
      { x: 5, y: 5 },
      { x: 5, y: 5.0000001 },
    ]);
    expect(() => geometry.build(previewContours(isolated))).toThrow(
      'too small',
    );
  });
  it('assembles connected arcs into a closed preview while keeping exact arc data', () => {
    const doc = createCutDocument();
    const frame = { x: 0, y: 0, width: 20, height: 20, rotation: 0 };
    const first = doc.addArc(frame, 0, 180);
    const second = doc.addArc(frame, 180, 180);
    doc.closePaths([first, second]);
    const before = serializeProject(doc, 'Arcs');
    const solid = geometry.build(previewContours(doc));
    expect(solid.slices[0].regions).toHaveLength(1);
    expect(contains(solid.slices[0].regions, { x: 20, y: 20 })).toBe(true);
    expect(serializeProject(doc, 'Arcs')).toBe(before);
    expect(doc.objects.every((object) => object.type === 'arc')).toBe(true);
  });
  it('does not manufacture a closed region from an incomplete connected chain', () => {
    const doc = createCutDocument();
    doc.addPolyline([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
    doc.addPolyline([
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
    expect(() => geometry.build(previewContours(doc))).toThrow(
      'visible closed Cut Path',
    );
  });
  it('renders a single circle as a solid disc without surrounding stock', () => {
    const doc = createCutDocument();
    doc.addShape('circle', {
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
    });
    const solid = geometry.build(previewContours(doc));
    for (const slice of solid.slices) {
      expect(slice.regions).toHaveLength(1);
      expect(slice.regions[0].holes).toHaveLength(0);
      expect(contains(slice.regions, { x: 60, y: 60 })).toBe(true);
      expect(contains(slice.regions, { x: 15, y: 15 })).toBe(false);
      expect(contains(slice.regions, { x: 5, y: 60 })).toBe(false);
    }
    expect(
      solid.slices.reduce((sum, slice) => sum + slice.depth, 0),
    ).toBeCloseTo(3, 12);
  });
  it('keeps disjoint circles as separate finished pieces', () => {
    const doc = createCutDocument();
    doc.addShape('circle', { x: 0, y: 0, width: 50, height: 50, rotation: 0 });
    doc.addShape('circle', {
      x: 120,
      y: 0,
      width: 50,
      height: 50,
      rotation: 0,
    });
    const solid = geometry.build(previewContours(doc));
    for (const slice of solid.slices) {
      expect(slice.regions).toHaveLength(2);
      expect(contains(slice.regions, { x: 35, y: 35 })).toBe(true);
      expect(contains(slice.regions, { x: 155, y: 35 })).toBe(true);
      expect(contains(slice.regions, { x: 95, y: 35 })).toBe(false);
    }
  });
  it('renders a nested circle as a hole and deeper contours as material islands', () => {
    const doc = createCutDocument();
    doc.addShape('circle', {
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
    });
    doc.addShape('circle', {
      x: 20,
      y: 20,
      width: 60,
      height: 60,
      rotation: 0,
    });
    const ring = geometry.build(previewContours(doc));
    for (const slice of ring.slices) {
      expect(slice.regions).toHaveLength(1);
      expect(slice.regions[0].holes).toHaveLength(1);
      expect(contains(slice.regions, { x: 15, y: 60 })).toBe(true);
      expect(contains(slice.regions, { x: 60, y: 60 })).toBe(false);
      expect(contains(slice.regions, { x: 5, y: 60 })).toBe(false);
    }
    doc.addShape('circle', {
      x: 40,
      y: 40,
      width: 20,
      height: 20,
      rotation: 0,
    });
    const island = geometry.build(previewContours(doc));
    for (const slice of island.slices) {
      expect(slice.regions).toHaveLength(2);
      expect(contains(slice.regions, { x: 60, y: 60 })).toBe(true);
      expect(contains(slice.regions, { x: 35, y: 60 })).toBe(false);
    }
  });
  it('requires a visible closed Cut Path to identify a finished piece', () => {
    const doc = createCutDocument();
    doc.addShape(
      'line',
      lineFromPoints({ x: 0, y: 0 }, { x: 30, y: 0 }, false),
    );
    expect(() => geometry.build(previewContours(doc))).toThrow(
      'visible closed Cut Path',
    );
  });
  it('preserves nested closed cut islands in every depth slice', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: 0, y: 0, width: 100, height: 100, rotation: 0 });
    doc.addRectangle({ x: 30, y: 30, width: 40, height: 40, rotation: 0 });
    const before = serializeProject(doc, 'Preview');
    const solid = geometry.build(previewContours(doc));
    expect(serializeProject(doc, 'Preview')).toBe(before);
    expect(solid.bounds).toEqual({ x: -10, y: -10, width: 120, height: 120 });
    for (const slice of solid.slices) {
      expect(contains(slice.regions, { x: 5, y: 5 })).toBe(false);
      expect(contains(slice.regions, { x: 20, y: 20 })).toBe(true);
      expect(contains(slice.regions, { x: 50, y: 50 })).toBe(false);
    }
  });
  it('creates open through-cuts, engravings and scores at distinct depths', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: -5, y: -5, width: 40, height: 20, rotation: 0 });
    doc.addShape(
      'line',
      lineFromPoints({ x: 0, y: 0 }, { x: 30, y: 0 }, false),
    );
    const engraving = doc.addLayer();
    doc.updateLayerProperties(engraving, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    doc.addShape(
      'line',
      lineFromPoints({ x: 0, y: 5 }, { x: 30, y: 5 }, false),
    );
    const score = doc.addLayer();
    doc.updateLayerProperties(score, {
      name: 'Score',
      type: 'score',
      color: '#303030',
    });
    doc.addShape(
      'line',
      lineFromPoints({ x: 0, y: 10 }, { x: 30, y: 10 }, false),
    );
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    const [base, middle, top] = solid.slices;
    expect(base.depth).toBe(2.8);
    expect(base.bottom).toBe(0);
    expect(middle.bottom).toBe(2.8);
    expect(top.bottom).toBe(2.9);
    for (const slice of solid.slices)
      expect(contains(slice.regions, local(15, 0))).toBe(false);
    expect(contains(base.regions, local(15, 5))).toBe(true);
    expect(contains(middle.regions, local(15, 5))).toBe(false);
    expect(contains(top.regions, local(15, 5))).toBe(false);
    expect(contains(base.regions, local(15, 10))).toBe(true);
    expect(contains(middle.regions, local(15, 10))).toBe(true);
    expect(contains(top.regions, local(15, 10))).toBe(false);
    expect(contains(top.regions, local(15, 10.09))).toBe(false);
    expect(contains(top.regions, local(15, 10.2))).toBe(true);
  });
  it('applies score and engraving only to the pieces they intersect', () => {
    const doc = createCutDocument();
    doc.addShape('circle', { x: 0, y: 0, width: 50, height: 50, rotation: 0 });
    doc.addShape('circle', {
      x: 100,
      y: 0,
      width: 50,
      height: 50,
      rotation: 0,
    });
    const engrave = doc.addLayer();
    doc.updateLayerProperties(engrave, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    doc.addShape(
      'line',
      lineFromPoints({ x: 115, y: 25 }, { x: 135, y: 25 }, false),
    );
    const score = doc.addLayer();
    doc.updateLayerProperties(score, {
      name: 'Score',
      type: 'score',
      color: '#303030',
    });
    doc.addShape(
      'line',
      lineFromPoints({ x: 15, y: 25 }, { x: 35, y: 25 }, false),
    );
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    const [base, middle, top] = solid.slices;
    expect(contains(base.regions, local(25, 25))).toBe(true);
    expect(contains(base.regions, local(125, 25))).toBe(true);
    expect(contains(middle.regions, local(25, 25))).toBe(true);
    expect(contains(middle.regions, local(125, 25))).toBe(false);
    expect(contains(top.regions, local(25, 25))).toBe(false);
    expect(contains(top.regions, local(125, 25))).toBe(false);
    expect(contains(top.regions, local(75, 25))).toBe(false);
  });
  it('flattens transformed ellipses within tolerance and ignores hidden layers', () => {
    const doc = createCutDocument();
    doc.addShape('ellipse', {
      x: 10,
      y: 20,
      width: 100,
      height: 40,
      rotation: 37,
      shear: 0.4,
    });
    const contour = previewContour(doc.objects[0], 'cut');
    expect(contour.closed).toBe(true);
    expect(contour.points.length).toBeGreaterThan(20);
    const shape = doc.objects[0];
    for (let i = 0; i < contour.points.length; i++) {
      const angle = ((i + 0.5) / contour.points.length) * 2 * Math.PI;
      const actual = shapeWorldPoint(shape, {
        x: shape.x + shape.width * (0.5 + 0.5 * Math.cos(angle)),
        y: shape.y + shape.height * (0.5 + 0.5 * Math.sin(angle)),
      });
      const a = contour.points[i],
        b = contour.points[(i + 1) % contour.points.length];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const t = Math.max(
        0,
        Math.min(
          1,
          ((actual.x - a.x) * dx + (actual.y - a.y) * dy) / (dx * dx + dy * dy),
        ),
      );
      expect(
        Math.hypot(actual.x - a.x - t * dx, actual.y - a.y - t * dy),
      ).toBeLessThanOrEqual(0.02);
    }
    expect(geometry.build([contour]).slices[0].regions.length).toBeGreaterThan(
      0,
    );
    doc.setLayerVisible(doc.activeLayerId, false);
    expect(previewContours(doc)).toEqual([]);
    expect(() => geometry.build([])).toThrow('no visible geometry');
  });
  it('engraves a closed outline as a groove rather than filling the interior', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: -5, y: -5, width: 40, height: 30, rotation: 0 });
    const engraving = doc.addLayer();
    doc.updateLayerProperties(engraving, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    doc.addRectangle({ x: 0, y: 0, width: 30, height: 20, rotation: 0 });
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    expect(contains(solid.slices[0].regions, local(15, 0))).toBe(true);
    expect(contains(solid.slices[2].regions, local(15, 0))).toBe(false);
    expect(contains(solid.slices[2].regions, local(15, 10))).toBe(true);
  });
  it('recesses filled engraving interiors while leaving unfilled outlines as grooves', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: 0, y: 0, width: 100, height: 70, rotation: 0 });
    const engraving = doc.addLayer();
    doc.updateLayerProperties(engraving, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    const filledId = doc.addRectangle({
      x: 10,
      y: 10,
      width: 30,
      height: 25,
      rotation: 0,
    });
    const filled = doc.objects.find((object) => object.id === filledId)!;
    doc.updateObject(filledId, {
      ...filled,
      fill: { color: '#f97316', opacity: 0.4 },
    });
    doc.addRectangle({ x: 60, y: 10, width: 25, height: 25, rotation: 0 });
    const before = serializeProject(doc, 'Filled engraving');
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    expect(contains(solid.slices[0].regions, local(25, 20))).toBe(true);
    expect(contains(solid.slices[1].regions, local(25, 20))).toBe(false);
    expect(contains(solid.slices[2].regions, local(25, 20))).toBe(false);
    expect(contains(solid.slices[2].regions, local(72, 20))).toBe(true);
    expect(contains(solid.slices[2].regions, local(60, 20))).toBe(false);
    expect(contains(solid.slices[2].regions, local(50, 20))).toBe(true);
    expect(serializeProject(doc, 'Filled engraving')).toBe(before);
    const { fill: _fill, ...outline } = doc.objects.find(
      (object) => object.id === filledId,
    )!;
    doc.updateObject(filledId, outline);
    const removed = geometry.build(previewContours(doc));
    expect(contains(removed.slices[2].regions, local(25, 20))).toBe(true);
    expect(contains(removed.slices[2].regions, local(10, 20))).toBe(false);
  });
  it('engraves multiple independent filled regions sharing an outline', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: 0, y: 0, width: 100, height: 80, rotation: 0 });
    const layer = doc.addLayer();
    doc.updateLayerProperties(layer, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    const firstId = doc.addRectangle({
      x: 10,
      y: 10,
      width: 50,
      height: 40,
      rotation: 0,
    });
    const secondId = doc.addRectangle({
      x: 40,
      y: 20,
      width: 40,
      height: 40,
      rotation: 0,
    });
    const first = doc.objects.find((shape) => shape.id === firstId)!;
    doc.updateObject(firstId, {
      ...first,
      fill: { color: '#f97316', opacity: 1, exclusions: [secondId] },
      fillRegions: [{ color: '#3366cc', opacity: 1, inclusions: [secondId] }],
    });
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    expect(contains(solid.slices[2].regions, local(20, 30))).toBe(false);
    expect(contains(solid.slices[2].regions, local(50, 30))).toBe(false);
    expect(contains(solid.slices[2].regions, local(70, 30))).toBe(true);
  });
  it('engraves only the intersection of the linked fill outlines', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: 0, y: 0, width: 100, height: 80, rotation: 0 });
    const layer = doc.addLayer();
    doc.updateLayerProperties(layer, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    const firstId = doc.addRectangle({
      x: 10,
      y: 10,
      width: 50,
      height: 40,
      rotation: 0,
    });
    const secondId = doc.addRectangle({
      x: 40,
      y: 20,
      width: 40,
      height: 40,
      rotation: 0,
    });
    const first = doc.objects.find((shape) => shape.id === firstId)!;
    doc.updateObject(firstId, {
      ...first,
      fill: { color: '#f97316', opacity: 1, inclusions: [secondId] },
    });
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    expect(contains(solid.slices[2].regions, local(50, 30))).toBe(false);
    expect(contains(solid.slices[2].regions, local(20, 30))).toBe(true);
    expect(contains(solid.slices[2].regions, local(70, 30))).toBe(true);
  });
  it('unions overlapping filled engravings and clips them to cut material', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: 0, y: 0, width: 80, height: 50, rotation: 0 });
    const engraving = doc.addLayer();
    doc.updateLayerProperties(engraving, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    for (const bounds of [
      { x: 10, y: 10, width: 30, height: 20, rotation: 0 },
      { x: 25, y: 10, width: 30, height: 20, rotation: 0 },
      { x: 70, y: 10, width: 20, height: 20, rotation: 0 },
    ]) {
      const id = doc.addRectangle(bounds);
      const shape = doc.objects.find((object) => object.id === id)!;
      doc.updateObject(id, {
        ...shape,
        fill: { color: '#3366cc', opacity: 1 },
      });
    }
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    for (const point of [
      local(15, 20),
      local(30, 20),
      local(50, 20),
      local(75, 20),
    ]) {
      expect(contains(solid.slices[0].regions, point)).toBe(true);
      expect(contains(solid.slices[2].regions, point)).toBe(false);
    }
    expect(contains(solid.slices[0].regions, local(85, 20))).toBe(false);
    expect(contains(solid.slices[2].regions, local(60, 20))).toBe(true);
  });
  it('leaves a nested boundary clear in a filled engraving as that boundary moves', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: 0, y: 0, width: 80, height: 60, rotation: 0 });
    const engraving = doc.addLayer();
    doc.updateLayerProperties(engraving, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    const outerId = doc.addRectangle({
      x: 10,
      y: 10,
      width: 50,
      height: 40,
      rotation: 0,
    });
    const innerId = doc.addRectangle({
      x: 20,
      y: 20,
      width: 10,
      height: 10,
      rotation: 0,
    });
    const outer = doc.objects.find((object) => object.id === outerId)!;
    doc.updateObject(outerId, {
      ...outer,
      fill: { color: '#3366cc', opacity: 1, exclusions: [innerId] },
    });
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    expect(contains(solid.slices[2].regions, local(15, 15))).toBe(false);
    expect(contains(solid.slices[2].regions, local(25, 25))).toBe(true);
    const inner = doc.objects.find((object) => object.id === innerId)!;
    doc.updateObject(innerId, {
      ...inner,
      fill: { color: '#ff0000', opacity: 1 },
    });
    expect(
      contains(
        geometry.build(previewContours(doc)).slices[2].regions,
        local(25, 25),
      ),
    ).toBe(false);
    doc.undo();
    doc.updateRectangle(innerId, { ...inner, x: 40 });
    const moved = geometry.build(previewContours(doc));
    expect(contains(moved.slices[2].regions, local(25, 25))).toBe(false);
    expect(contains(moved.slices[2].regions, local(45, 25))).toBe(true);
    doc.updateLayerProperties(engraving, {
      name: 'Artwork',
      type: 'artwork',
      color: '#303030',
    });
    const outerLayer = doc.addLayer();
    doc.updateLayerProperties(outerLayer, {
      name: 'Engrave again',
      type: 'engrave',
      color: '#303030',
    });
    doc.moveObjectsToLayer([outerId], outerLayer);
    const artworkBoundary = geometry.build(previewContours(doc));
    expect(contains(artworkBoundary.slices[2].regions, local(45, 25))).toBe(
      true,
    );
    expect(contains(artworkBoundary.slices[2].regions, local(25, 25))).toBe(
      false,
    );
  });
  it('preserves holes within filled compound text contours in the engraving', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: 0, y: 0, width: 60, height: 60, rotation: 0 });
    const engraving = doc.addLayer();
    doc.updateLayerProperties(engraving, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    const outer = [
      { x: 10, y: 10 },
      { x: 50, y: 10 },
      { x: 50, y: 50 },
      { x: 10, y: 50 },
    ];
    const hole = [
      { x: 20, y: 20 },
      { x: 40, y: 20 },
      { x: 40, y: 40 },
      { x: 20, y: 40 },
    ];
    const id = doc.addText(
      { x: 10, y: 10, width: 40, height: 40, rotation: 0 },
      'O',
      10,
      [outer, hole],
    );
    const shape = doc.objects.find((object) => object.id === id)!;
    doc.updateObject(id, { ...shape, fill: { color: '#000000', opacity: 1 } });
    const contours = previewContours(doc).filter(
      (contour) => contour.operation === 'engrave',
    );
    expect(contours).toHaveLength(2);
    expect(contours.map((contour) => contour.filledEngravingGroup)).toEqual([
      id,
      id,
    ]);
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    expect(contains(solid.slices[2].regions, local(15, 15))).toBe(false);
    expect(contains(solid.slices[2].regions, local(30, 30))).toBe(true);
    const circleId = doc.addShape('circle', {
      x: 25,
      y: 25,
      width: 10,
      height: 10,
      rotation: 0,
    });
    const circle = doc.objects.find((object) => object.id === circleId)!;
    doc.updateObject(circleId, {
      ...circle,
      fill: { color: '#000000', opacity: 1 },
    });
    const nested = geometry.build(previewContours(doc));
    const nestedLocal = (x: number, y: number) => ({
      x: x - nested.bounds.x,
      y: y - nested.bounds.y,
    });
    expect(contains(nested.slices[2].regions, nestedLocal(30, 30))).toBe(false);
    expect(contains(nested.slices[2].regions, nestedLocal(22, 22))).toBe(true);
  });
  it('uses transformed curve interiors and limits filled-area behavior to engraving layers', () => {
    const doc = createCutDocument();
    doc.addRectangle({ x: 0, y: 0, width: 100, height: 80, rotation: 0 });
    const engraving = doc.addLayer();
    doc.updateLayerProperties(engraving, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    const id = doc.addShape('ellipse', {
      x: 20,
      y: 20,
      width: 40,
      height: 20,
      rotation: 37,
      shear: 0.25,
    });
    const shape = doc.objects.find((object) => object.id === id)!;
    doc.updateObject(id, { ...shape, fill: { color: '#000000', opacity: 1 } });
    const score = doc.addLayer();
    doc.updateLayerProperties(score, {
      name: 'Score',
      type: 'score',
      color: '#303030',
    });
    const scoreId = doc.addRectangle({
      x: 65,
      y: 50,
      width: 20,
      height: 20,
      rotation: 0,
    });
    const scoreShape = doc.objects.find((object) => object.id === scoreId)!;
    doc.updateObject(scoreId, {
      ...scoreShape,
      fill: { color: '#000000', opacity: 1 },
    });
    const before = serializeProject(doc, 'Curved fill');
    const solid = geometry.build(previewContours(doc));
    const local = (x: number, y: number) => ({
      x: x - solid.bounds.x,
      y: y - solid.bounds.y,
    });
    expect(contains(solid.slices[2].regions, local(40, 30))).toBe(false);
    expect(contains(solid.slices[2].regions, local(75, 60))).toBe(true);
    expect(contains(solid.slices[2].regions, local(65, 60))).toBe(false);
    expect(serializeProject(doc, 'Curved fill')).toBe(before);
  });
  it('positions transformed nested cuts and grooves on their actual geometry', () => {
    const doc = createCutDocument();
    doc.addRectangle({
      x: 0,
      y: 0,
      width: 100,
      height: 60,
      rotation: 30,
      shear: 0.2,
    });
    const outer = doc.objects[0];
    doc.addRectangle({
      x: 30,
      y: 20,
      width: 40,
      height: 20,
      rotation: 30,
      shear: 0.2,
    });
    const mapped = (x: number, y: number) => shapeWorldPoint(outer, { x, y });
    doc.addShape('line', lineFromPoints(mapped(75, 10), mapped(90, 10), false));
    const engraved = doc.addLayer();
    doc.updateLayerProperties(engraved, {
      name: 'Engrave',
      type: 'engrave',
      color: '#303030',
    });
    doc.addShape('line', lineFromPoints(mapped(10, 10), mapped(25, 10), false));
    const scored = doc.addLayer();
    doc.updateLayerProperties(scored, {
      name: 'Score',
      type: 'score',
      color: '#303030',
    });
    doc.addShape('line', lineFromPoints(mapped(10, 15), mapped(25, 15), false));
    const solid = geometry.build(previewContours(doc));
    const local = (p: WorldPoint) => ({
      x: p.x - solid.bounds.x,
      y: p.y - solid.bounds.y,
    });
    const [base, middle, top] = solid.slices;
    expect(contains(base.regions, local(mapped(10, 10)))).toBe(true);
    expect(contains(base.regions, local(mapped(50, 30)))).toBe(false);
    expect(contains(base.regions, local(mapped(82.5, 10)))).toBe(false);
    expect(contains(base.regions, local(mapped(17.5, 10)))).toBe(true);
    expect(contains(middle.regions, local(mapped(17.5, 10)))).toBe(false);
    expect(contains(middle.regions, local(mapped(17.5, 15)))).toBe(true);
    expect(contains(top.regions, local(mapped(17.5, 15)))).toBe(false);
  });
  it('reports duplicate cuts and contours too small for preview precision', () => {
    const doc = createCutDocument();
    const bounds = { x: 0, y: 0, width: 10, height: 10, rotation: 0 };
    doc.addRectangle(bounds);
    doc.addRectangle(bounds);
    expect(() => geometry.build(previewContours(doc))).toThrow(
      'duplicates another cut contour',
    );
    const small = createCutDocument();
    small.addRectangle({ ...bounds, width: 0.0001 });
    expect(() => geometry.build(previewContours(small))).toThrow('too small');
  });
});
