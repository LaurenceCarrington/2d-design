# 2D Design

2D Design is a browser-based vector editor for drawing artwork and preparing designs for laser cutting and engraving. Draw on an unbounded canvas measured in millimetres, edit shapes and curves, preview cut pieces in 3D, and export your design for use in other tools.

Open the editor from the repository’s GitHub Pages deployment. The editor runs in the browser and works without an account or an application server.

## First design

1. Choose **File → New** to start a blank project. Choose a tool from **Shapes**, **Lines**, **Arcs** or **Text**, or find it using **Search**.
2. Hold **Space** and drag to pan. Scroll or pinch to zoom at the pointer. Use **Settings → Snapping** to set the grid interval or enable object snaps.
3. Choose **Select** and click an outline to move, resize or rotate it. Use **Properties** to enter measurements and **Node Editing** to refine supported paths. Use **Undo** and **Redo** to step through completed edits.
4. Use **Layers** to organise artwork. A layer can be hidden, locked or assigned an Artwork, Cut, Engrave or Score type. Open the **3D Visualiser** with at least one visible closed contour on a Cut layer to preview the pieces and their holes.
5. Choose **File → Save As** and select the editable JSON project format. Reopen it with **File → Open**. Choose **File → Export** when you need an artwork or fabrication file.

For a laser cutter, open **Settings → Guides**, set the bed width and height in millimetres and enable **Show work area**. The shaded area falls outside the bed. Choose **Fit work area to view** to see the whole outline. The guide is saved in your browser and does not appear in exports or crop your artwork.

## Create a project with AI

Download the [2D Design skill](https://github.com/LaurenceCarrington/2d-design-skill) and follow its setup guide for your AI agent. For simple shapes in an ordinary chat, attach [CHAT.md](https://github.com/LaurenceCarrington/2d-design-skill/blob/main/CHAT.md). The AI runs separately from the editor.

> Make a 180 × 100 × 66 mm desk organiser for 3 mm plywood with six compartments. Add a scored frame and engrave STUDIO on the front. Return an editable 2D Design JSON project and an SVG preview.

Choose **File → Open** and select the project JSON. Check dimensions, layer assignments and joint fit before cutting. See **Help → AI project files** for a shorter first project.

## Tools

- **Drawing and editing** supports basic shapes, straight lines, polylines, freehand strokes, splines and three arc construction methods. Text can follow a guide path or be converted to editable outlines.
- **Contour** on the selection bar adds a separate editable outline inside or outside each selected closed shape. Set a shared offset in millimetres and preview the results together. Optional path smoothing softens irregular edges and can change the distance near corners. Leave it at 0% for the original offset. Each outline stays on the same layer as its original.
- **Shapes → Contour** keeps the settings open while you hover to preview and click individual objects. Use Outside to surround open paths. Images use their rectangular bounds. Press Escape to finish.
- **Dimension Tools** uses the ruler on the left to measure distances, horizontal and vertical spans, angles, radii, diameters and rectangular areas. Choose **Hover Measure** and point at an edge for its length or inside a shape for dimensions, area, perimeter and angles. For manual measurements, click points or drag. Press **Escape** to clear the result. Measurements are temporary and never exported.
- **Fill** offers solid colour, patterns and two-colour linear or radial gradients. Hover over an enclosed region to preview the fill and click to apply it. The fill respects interior holes and can be selected and moved separately from its outlines. Use **Delete → Delete Fill** to remove it.
- **Pattern fills** have an optional background colour with independent opacity. Patterns include hatch, crosshatch, dashed lines, staggered dashes, zigzag, brickwork, basket weave, honeycomb, diamonds and crosses. Adjust spacing, direction, line width, colour and opacity.
- **Images** can be embedded in a project or traced into editable outlines or centre lines using **Raster to Vector**.
- **Generators** builds living hinges, involute gears, kerf and thickness tests, compartment and sliding lid boxes, jigsaw puzzles, QR codes, Voronoi panels and clock faces. Box Joint also makes open and closed boxes. Open a generator from the menu or Search, adjust the live preview and choose **Insert paths**. Each layout is editable and can be undone in one step. See **Help → Generators** for setup, fit and assembly tips.

The 3D Visualiser shows cut pieces, holes and grooves with adjustable material and thickness previews. Set material, kerf and machine parameters separately in your laser software.

## Save, recover and export

Editable projects are **2D Design JSON files**. The **Save** command uses direct file access where the browser supports it. **Save As** downloads a copy. Projects from the older Vectora editor use a separate file format and require conversion.

Project edits and image tracing run locally in the browser. If you enable **Settings → Recovery**, the editor stores completed edits in that browser’s IndexedDB and can restore recent copies. The deployed app can reopen offline once its assets have been cached. Keep separate JSON saves for portable backups.

| Format | What it preserves |
| --- | --- |
| **JSON** | Editable 2D Design objects, layers and settings in the project. |
| **SVG** | Scaled vector artwork with fills, gradients and embedded images. |
| **DXF** | CAD geometry in millimetres, including clipped line paths for pattern fills. Hide layers containing raster images or gradients before exporting. |
| **PDF** | A physical-size vector page with fills and gradients. Hide layers containing raster images before exporting. |
| **PNG** | Raster artwork, including images and gradients, with transparent background and selectable DPI. |

Artwork exports use visible layers. Check the exported size and layer geometry in the receiving application before cutting.

## Run locally

Use Node.js 24 and npm, matching the GitHub Pages build.

```sh
npm ci
npm run dev
```

Run `npm run typecheck` and `npm test` to check the code. For the browser suite, install Chromium with `npx playwright install chromium` and run `npm run test:browser`. Use `npm run build` to generate `dist/` and `npm run preview` to serve the build locally.

## GitHub Pages

Under **Settings → Pages**, set **Source** to **GitHub Actions**. The [deployment workflow](.github/workflows/deploy.yml) runs TypeScript checks, unit tests, the production build, browser tests and the offline recovery test on pushes to `main` and `fix/**` branches and on pull requests to `main`. Only a passing `main` build publishes `dist/`. The workflow can also run manually from the **Actions** tab. Vite uses relative asset paths so the site works under a repository subpath.

## Project documentation

- [Architecture](docs/architecture.md)
- [Project format](docs/project-format.md)
- [Testing](tests/README.md)
- [Bundled font sources and licences](public/fonts/README.md)
- [Third-party notices](public/licenses/)
