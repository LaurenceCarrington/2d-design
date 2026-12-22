import createClipper from 'clipper2-wasm/dist/es/clipper2z.js';
import wasmUrl from 'clipper2-wasm/dist/es/clipper2z.wasm?url';
import type { MainModule } from 'clipper2-wasm/dist/clipper2z';

let clipperPromise: Promise<MainModule> | undefined;
/** Loads the WebAssembly module on demand and retries after an initialization failure. */
export function loadClipper(): Promise<MainModule> {
  if (!clipperPromise)
    clipperPromise = createClipper({ locateFile: () => wasmUrl }).catch(
      (error: unknown) => {
        clipperPromise = undefined;
        throw error;
      },
    );
  return clipperPromise;
}
