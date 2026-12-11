// Rasterizes an SVG snapshot to a transparent PNG at a physical DPI.
import type { ExportSnapshot } from './export-svg';
import { exportSvg } from './export-svg';

/** Inserts a PNG pHYs chunk so image software can recover the chosen physical resolution. */
async function withDensity(blob: Blob, dpi: number): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (
    bytes.length < 33 ||
    !signature.every((value, index) => bytes[index] === value)
  )
    throw new Error('The browser produced an invalid PNG.');
  const chunk = new Uint8Array(21),
    view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4);
  const pixelsPerMetre = Math.round(dpi / 0.0254);
  view.setUint32(8, pixelsPerMetre);
  view.setUint32(12, pixelsPerMetre);
  chunk[16] = 1;
  // PNG uses CRC-32 over each chunk's type and data.
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4, 17)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  view.setUint32(17, (crc ^ 0xffffffff) >>> 0);
  const pieces: BlobPart[] = [bytes.slice(0, 33), chunk];
  for (let offset = 33; offset < bytes.length;) {
    if (offset + 12 > bytes.length)
      throw new Error('The browser produced an invalid PNG.');
    const length = new DataView(
        bytes.buffer,
        bytes.byteOffset + offset,
        4,
      ).getUint32(0),
      end = offset + length + 12;
    if (end > bytes.length)
      throw new Error('The browser produced an invalid PNG.');
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (type !== 'pHYs') pieces.push(bytes.slice(offset, end));
    offset = end;
  }
  return new Blob(pieces, { type: 'image/png' });
}

/** Renders visible artwork at the requested dots per inch, with bounded allocation. */
export async function exportPng(
  snapshot: ExportSnapshot,
  dpi: number,
): Promise<Blob> {
  if (!Number.isFinite(dpi) || dpi < 1 || dpi > 2400)
    throw new Error('Enter a resolution between 1 and 2400 DPI.');
  const width = Math.max(1, Math.ceil((snapshot.bounds.width * dpi) / 25.4));
  const height = Math.max(1, Math.ceil((snapshot.bounds.height * dpi) / 25.4));
  if (width > 16384 || height > 16384 || width * height > 32_000_000)
    throw new Error(
      'PNG is too large at this resolution. Reduce the DPI or export SVG.',
    );
  const url = URL.createObjectURL(
    new Blob([exportSvg(snapshot)], { type: 'image/svg+xml;charset=utf-8' }),
  );
  const image = new Image(),
    canvas = document.createElement('canvas');
  try {
    image.src = url;
    await image.decode();
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The browser could not create the PNG.');
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) =>
          value
            ? resolve(value)
            : reject(new Error('The browser could not encode the PNG.')),
        'image/png',
      ),
    );
    return await withDensity(blob, dpi);
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}
