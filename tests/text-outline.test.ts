// Verifies font curves remain exact, persistent and exportable fabrication outlines.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import * as opentype from 'opentype.js';
import { outlineText } from '../src/geometry/text-outline';
import { createDocument } from '../src/document/document';
import { shapeBounds } from '../src/geometry/shape-geometry';
import { parseProject, serializeProject } from '../src/io/project-json';
import { exportSvg, snapshotForExport } from '../src/io/export-svg';
import { exportDxf } from '../src/io/export-dxf';
import { exportPdf } from '../src/io/export-pdf';
import { previewContours } from '../src/geometry/preview-contours';
import { createClipperPreviewGeometry } from '../src/geometry/preview-clipper';

const data = readFileSync('public/fonts/montserrat-regular.ttf');
const font = opentype.parse(
  data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
);

describe('text outlines', () => {
  it('preserves the original glyph bounds and nested counters', () => {
    const outline = outlineText(font, 'O', 12.123, -7.456, 5)!;
    expect(outline.contours).toHaveLength(2);
    const doc = createDocument();
    doc.addText(outline.bounds, 'O', 5, outline.contours);
    const bounds = shapeBounds(doc.objects[0]);
    const glyph = font
      .getPath('O', 12.123, -7.456 + (font.ascender / font.unitsPerEm) * 5, 5)
      .getBoundingBox();
    expect(bounds.x).toBeCloseTo(glyph.x1, 9);
    expect(bounds.y).toBeCloseTo(glyph.y1, 9);
    expect(bounds.x + bounds.width).toBeCloseTo(glyph.x2, 9);
    expect(bounds.y + bounds.height).toBeCloseTo(glyph.y2, 9);
    const loaded = parseProject(serializeProject(doc, 'Text'));
    expect(loaded.objects[0]).toEqual(doc.objects[0]);
    const invalid = JSON.parse(serializeProject(doc, 'Text'));
    invalid.objects[0].contours[0][0].x = 'invalid';
    expect(() => parseProject(JSON.stringify(invalid))).toThrow(
      'invalid or unsupported',
    );
    const snapshot = snapshotForExport(doc);
    expect(exportSvg(snapshot)).toContain('<path');
    expect(exportDxf(snapshot).match(/\nSPLINE\n/g)?.length).toBe(2);
    expect(exportPdf(snapshot)).toContain(' c\n');
    doc.updateLayerProperties(doc.activeLayerId, {
      name: 'Layer 1',
      type: 'cut',
      color: '#303030',
    });
    expect(previewContours(doc)).toHaveLength(2);
  });
  it('handles ordinary printable characters and rejects missing glyphs', () => {
    for (const char of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{};:\'",.<>/?\\|')
      expect(outlineText(font, char, 0, 0, 5), char).toBeDefined();
    expect(() => outlineText(font, '🐸', 0, 0, 5)).toThrow('does not support');
    expect(outlineText(font, '   \n', 0, 0, 5)).toBeUndefined();
  });
  it('preserves the hole in a cut letter in the 3D preview', async () => {
    const require = createRequire(import.meta.url);
    const factory = require('clipper2-wasm');
    const wasm = readFileSync(
      require.resolve('clipper2-wasm/dist/umd/clipper2z.wasm'),
    );
    const geometry = createClipperPreviewGeometry(
      await factory({ wasmBinary: wasm }),
    );
    const doc = createDocument();
    doc.updateLayerProperties(doc.activeLayerId, {
      name: 'Layer 1',
      type: 'cut',
      color: '#303030',
    });
    const outline = outlineText(font, 'O', 0, 0, 20)!;
    doc.addText(outline.bounds, 'O', 20, outline.contours);
    const solid = geometry.build(previewContours(doc));
    expect(solid.slices[0].regions).toHaveLength(1);
    expect(solid.slices[0].regions[0].holes).toHaveLength(1);
  });
});
