# JSON project format

File → Save writes a UTF-8 JSON document with `format: "2d-design"`. Rectangle-only projects use version 1; projects containing other shapes use version 2, and projects with lines use version 3, projects with polylines use version 4, projects with freehand strokes use version 5, projects with layer visibility, locking, or a replacement layer use version 6, and projects with multiple layers use version 7. Versions 1 through 7 remain readable by this editor. The project records its name, `unit: "mm"`, active layer ID, ordered layers (`id` and `name`), and ordered artwork objects. Each object records its stable `id`, `type`, `layerId`, `name`, `x`, `y`, `width`, `height`, and `rotation` in degrees. Its optional `shear` stores the dimensionless local horizontal shear used by affine transforms. Version 2 also supports ellipse, circle, polygon, star, and heart primitives. Polygons and stars store an integer `count` from 3 to 64. A version 3 line is a local horizontal segment of positive `width` and zero `height`, rotated about its midpoint. Version 4 polylines and version 5 freehand strokes contain an ordered `vertices` array of original millimetre points and a `basis` frame used to apply the object’s affine transform. Freehand vertices are captured pointer samples joined by straight segments. Version 6 stores the active layer’s stable ID and optional `visible` and `locked` flags. Version 7 stores multiple layers in top-to-bottom order and preserves each object’s layer ID. Numbers are serialized without display rounding.

Projects containing arcs use version 8. An arc stores `arcStart` and signed `arcSweep` in degrees on its local ellipse frame; rotation and shear transform that exact curve. Versions 1 through 8 are readable.

Projects with a custom layer type or colour use version 9. Layers may contain `type` (`cut`, `engrave`, or `score`) and `color` (a six-digit `#rrggbb` value). Missing values default to Cut and `#303030`. These properties describe the layer and its canvas display; they do not set machine parameters or change artwork export colours. Versions 1 through 9 remain readable.

Version 10 adds the explicit `artwork` layer type. New layers use Artwork by default; it is not a fabrication operation and is excluded from the 3D preview. An omitted type continues to mean Cut in all versions, preserving older projects. Versions 1 through 10 remain readable.

Version 11 stores an editable `path` with `nodes`, a boolean `closed` flag, and an affine `basis` frame. Each node has millimetre `x` and `y` coordinates and optional absolute `in` and `out` cubic Bézier control points. A segment without controls is straight; otherwise its missing control defaults to its adjacent anchor. Original controls are preserved, including across exact de Casteljau subdivision. Versions 1 through 11 remain readable.

Version 12 adds `text` objects containing the original string, a font size in millimetres, and an array of closed glyph contours. Each contour retains exact cubic Bézier controls in the object's shared affine basis. Version 12 text uses the bundled Montserrat Regular font when edited.

Version 13 adds a bundled `fontId` and, for single-line engraving fonts, `strokePaths` containing the original open or closed glyph strokes in the same affine basis. The display contours and fabrication strokes remain independent of installed fonts. Unsupported characters are reported rather than replaced silently. Versions 1 through 13 remain readable.

Version 14 stores a `closed: true` flag on an arc when its endpoints are joined by a straight closing edge. The arc remains an exact ellipse segment; the closing edge is part of its outline. Versions 1 through 14 remain readable.

Version 15 adds a solid `fill` with a hexadecimal colour and opacity. Version 16 allows `fill: null` on text to explicitly remove its default fill.

Versions 17 and 18 add `exclusions` and `inclusions` respectively. These arrays reference object IDs that subtract from or constrain the filled area. Version 19 adds `fillRegions` for additional fills on the same outline.

Version 20 introduces independently editable `fill-region` objects with closed contours and their own affine basis. When opening earlier files the editor detaches solid fills where their shape can be preserved. In newer files, attached fills such as QR modules stay attached.

Version 21 adds an optional node `kind` of `smooth` or `symmetric` for linked Bézier handles.

Version 22 adds an `image` object with an embedded PNG data URL and normalized `opacity` and `saturation` values. Its millimetre frame and affine transform remain editable; no external image file is needed to reopen the project. Versions 1 through 22 remain readable.

Version 23 adds an optional `mirrored: true` flag to the affine frame. It represents an exact reflection in the local vertical axis before shear and rotation; primitive, curve, text, and image data remain editable. Versions 1 through 23 remain readable.

Version 24 stores optional visual `stroke` settings: width in millimetres and a solid, dashed, or dotted pattern. Stroke styling does not change the underlying cutting geometry. Versions 1 through 24 remain readable.

Version 25 stores rational quadratic fillets. A path node's `weight` and outgoing control define the conic segment ending at the next anchor.

Version 26 adds `textBaseline`, a polyline in the original text basis. Version 27 adds `textGuidePosition` with the offset along that guide (`start`) and perpendicular clearance (`gap`), both in millimetres.

Version 28 adds an optional `pattern` object within `fill` or a `fillRegions` entry. It stores `kind` (`hatch` or `crosshatch`), `spacing` (0.25–100 mm), `angle` (0 ≤ degrees < 180), and `width` (0.05–10 mm, no greater than spacing). Colour and opacity remain in the parent fill. The pattern is anchored to the object's local frame; the fill contours are still the geometry defining its boundary. No SVG paint definitions or generated hatch segments need to be saved. Previous project versions remain readable.

Version 29 adds repeating line motifs to the same pattern object: `dashed`, `staggered`, `zigzag`, `brick`, `basket-weave`, `honeycomb`, `diamonds` and `crosses`. Spacing sets the base repeat unit in millimetres; individual motifs can span multiple units. Existing hatch and crosshatch projects still use version 28.

Version 30 adds an optional `gradient` object within `fill` or a `fillRegions` entry. It stores `kind` (`linear` or `radial`), `endColor` (six-digit RGB hex) and `angle` (0 ≤ degrees < 360). The parent `color` is the start colour and `opacity` applies to the entire gradient. The gradient uses the fill's local bounding frame and cannot coexist with `pattern` in the same fill. Versions 1 through 29 remain readable.

The file contains document data rather than SVG elements, selection handles, viewport state, or undo history. File → Open validates the format, version, units, fields, layer references, object IDs, and finite dimensions before creating an independent document with fresh history. Dimensions must be positive except for a line's zero local height. Layer IDs must be unique, every object must reference an existing layer, and the active layer must exist. Unsupported data is rejected rather than discarded.
