# Large-document checks

Run the browser benchmark with `npm run test:browser -- tests/browser/performance-bench.pw.ts --workers=1`. It opens documents containing 1,000 and 10,000 small rectangles, measures synchronous input-handler time for single-object movement, marquee selection, group movement, panning and zooming, and verifies large layer-list scrolling, keyboard access, undo and cancellation.

The reported timings exclude browser painting, compositor work and input scheduling; they are not frame-rate guarantees. Results vary with the browser and hardware. Complex paths, heavily interleaved selections, group rotation or resizing, an open Properties panel, exports and 3D preview can be more expensive than the rectangle fixture. The regular geometry and history paths remain authoritative for these operations.

Artwork elements and individual selection outlines are reused by stable ID. Exact object bounds are cached for hit testing; outline tests still decide the final hit. Collapsed layer lists have no object rows, and large expanded lists render a scroll window. During large group moves, consecutive selected runs can use temporary SVG translations; interleaved selections fall back to the ordinary geometry update. A completed gesture still commits full-precision document geometry as one history entry.
