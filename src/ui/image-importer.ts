// Imports a self-contained raster image into the millimetre-based document.
import type { DesignDocument } from '../document/document';
import type { ToolState } from '../app/tool-state';
import type { SelectionState } from '../app/selection-state';
import type { Workspace } from '../rendering/workspace';
import {
  MAX_RASTER_BYTES,
  MAX_RASTER_PIXELS,
  validateRasterImage,
} from '../io/raster-image';
import { screenToWorld } from '../rendering/viewport';

/** Converts a canvas to an embedded PNG, rejecting images too large for projects. */
async function pngData(canvas: HTMLCanvasElement): Promise<string> {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (result) =>
        result
          ? resolve(result)
          : reject(new Error('Could not encode this image.')),
      'image/png',
    ),
  );
  if (blob.size > MAX_RASTER_BYTES)
    throw new Error(
      'This image is too large to embed. Choose a smaller image.',
    );
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Could not read this image.'));
    reader.onerror = () => reject(new Error('Could not read this image.'));
    reader.readAsDataURL(blob);
  });
}

/** Provides a file picker that inserts an image on the active editable layer. */
export function createImageImporter(
  design: DesignDocument,
  tools: ToolState,
  selection: SelectionState,
  workspace: Workspace,
  signal: AbortSignal,
): { element: HTMLInputElement; open(): void } {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';
  input.hidden = true;
  input.addEventListener(
    'change',
    async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      const layerId = design.activeLayerId;
      try {
        if (!design.canEditLayer(layerId))
          throw new Error(
            'Choose a visible, unlocked layer before inserting an image.',
          );
        await validateRasterImage(file);
        const bitmap = await createImageBitmap(file, {
          imageOrientation: 'from-image',
        });
        let data: string;
        const width = bitmap.width;
        const height = bitmap.height;
        try {
          if (width < 1 || height < 1 || width * height > MAX_RASTER_PIXELS)
            throw new Error('Choose an image with at most 40 million pixels.');
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Could not process this image.');
          context.drawImage(bitmap, 0, 0);
          data = await pngData(canvas);
        } finally {
          bitmap.close();
        }
        if (signal.aborted) return;
        if (design.activeLayerId !== layerId || !design.canEditLayer(layerId))
          throw new Error(
            'The active layer changed. Please insert the image again.',
          );
        const viewport = workspace.navigation.getViewport();
        const rect = workspace.element.getBoundingClientRect();
        const centre = screenToWorld(
          { x: rect.width / 2, y: rect.height / 2 },
          viewport,
        );
        // Use the standard 96 CSS pixels per inch for initial physical dimensions.
        const scale = Math.min(
          1,
          (rect.width * 0.7) / viewport.scale / ((width * 25.4) / 96),
          (rect.height * 0.7) / viewport.scale / ((height * 25.4) / 96),
        );
        const widthMm = ((width * 25.4) / 96) * scale;
        const heightMm = ((height * 25.4) / 96) * scale;
        workspace.cancelGesture();
        design.addImage(
          {
            x: centre.x - widthMm / 2,
            y: centre.y - heightMm / 2,
            width: widthMm,
            height: heightMm,
            rotation: 0,
          },
          data,
        );
        selection.setSelectedId(null);
        tools.setActive('select');
      } catch (error) {
        if (!signal.aborted)
          window.alert(
            error instanceof Error
              ? error.message
              : 'Could not insert this image.',
          );
      }
    },
    { signal },
  );
  return {
    element: input,
    /** Opens the native file picker during the user's activation gesture. */
    open() {
      input.click();
    },
  };
}
