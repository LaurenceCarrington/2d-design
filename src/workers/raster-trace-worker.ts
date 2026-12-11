// Runs image tracing away from the editor's interaction thread.
import {
  traceImage,
  type TraceMode,
  type TraceSettings,
} from '../geometry/raster-trace/trace';
let source: ImageData | undefined;
self.onmessage = (event: MessageEvent) => {
  const message = event.data;
  if (message.type === 'source') {
    source = message.image;
    return;
  }
  try {
    if (!source) throw new Error('Choose an image first.');
    const result = traceImage(
      source,
      message.mode as TraceMode,
      message.settings as TraceSettings,
    );
    self.postMessage(
      { id: message.id, result },
      { transfer: [result.preview.data.buffer] },
    );
  } catch (error) {
    self.postMessage({
      id: message.id,
      error:
        error instanceof Error ? error.message : 'Could not trace the image.',
    });
  }
};
