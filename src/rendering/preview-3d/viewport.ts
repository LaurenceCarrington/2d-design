// Lazily renders temporary fabrication cross-sections using Three.js and Clipper2 WASM.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import createClipper from 'clipper2-wasm/dist/es/clipper2z.js';
import wasmUrl from 'clipper2-wasm/dist/es/clipper2z.wasm?url';
import type { MainModule } from 'clipper2-wasm/dist/clipper2z';
import type { DesignDocument } from '../../document/document';
import type { WorldPoint } from '../viewport';
import { previewContours } from '../../geometry/preview-contours';
import { previewDepthSlices } from '../../geometry/preview-depths';
import { createClipperPreviewGeometry } from '../../geometry/preview-clipper';
import type { PreviewRegion } from '../../geometry/preview-solid';
import { PREVIEW_3D } from './config';
import { assignPreviewSurfaceGroups } from './surface-groups';
import { anchorSurfaceUvs } from './surface-uv';
import { createSwatchTexture } from './swatch-texture';
import {
  DEFAULT_PREVIEW_MATERIAL,
  MATERIAL_PREVIEW_PIXELS,
  type PreviewMaterial,
  type PreviewTexture,
} from './materials';

/** Texture tiles cover 150 mm in document space and load when selected. */
const TEXTURE_TILE_MM = 150;
const TEXTURE_URLS: Record<PreviewTexture, string> = {
  acrylic: new URL('./textures/acrylic.jpg', import.meta.url).href,
  metal: new URL('./textures/metal.jpg', import.meta.url).href,
  birch: new URL('./textures/birch.jpg', import.meta.url).href,
  oak: new URL('./textures/oak.jpg', import.meta.url).href,
  walnut: new URL('./textures/walnut.jpg', import.meta.url).href,
  mdf: new URL('./textures/mdf.jpg', import.meta.url).href,
};

/** A loaded image is shared by all uses of a texture in one preview session. */
interface MaterialTexture {
  texture: THREE.Texture;
  ready: boolean;
  failed: boolean;
}

let clipperPromise: Promise<MainModule> | undefined;
/** Loads the WebAssembly module on demand and retries after an initialization failure. */
function loadClipper(): Promise<MainModule> {
  if (!clipperPromise)
    clipperPromise = createClipper({ locateFile: () => wasmUrl }).catch(
      (error: unknown) => {
        clipperPromise = undefined;
        throw error;
      },
    );
  return clipperPromise;
}

/** Fixed camera directions available inside the 3D preview. */
export type PreviewView = 'isometric' | 'top' | 'front' | 'right';

/** An owned 3D viewport and its fixed camera orientations. */
export interface PreviewViewport {
  readonly isEmpty: boolean;
  setView(view: PreviewView): void;
  resetCamera(): void;
  setMaterial(preset: PreviewMaterial): void;
  releaseMaterial(preset: PreviewMaterial): void;
  setDimensions(sheetThickness: number, engraveDepth: number): void;
  setMaterialPreviews(previews: readonly MaterialPreview[]): void;
  updateMaterialPreviews(previews: readonly MaterialPreview[]): void;
  dispose(): void;
}

/** A preset and its independently accessible, decorative thumbnail canvas. */
export interface MaterialPreview {
  preset: PreviewMaterial;
  readonly canvas: HTMLCanvasElement;
}

/** Builds and frames the current document, returning an idempotent cleanup handle. */
export async function createPreviewViewport(
  container: HTMLElement,
  documentModel: DesignDocument,
  onTextureError: (message: string) => void = () => {},
): Promise<PreviewViewport> {
  const contours = previewContours(documentModel);
  const solid = contours.length
    ? createClipperPreviewGeometry(await loadClipper()).build(contours)
    : undefined;
  if (!container.isConnected)
    throw new DOMException('Preview was closed.', 'AbortError');
  // Empty views use a camera framing size only; no sheet or geometry is created.
  const { width, height } = solid?.bounds ?? { width: 200, height: 200 };
  const scene = new THREE.Scene();
  // Use the editor's shared canvas colour for the opaque WebGL background.
  const canvasBackground = getComputedStyle(container)
    .getPropertyValue('--canvas-background')
    .trim();
  scene.background = new THREE.Color(canvasBackground || '#f5f5f7');
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b5ae, 1.15));
  const light = new THREE.DirectionalLight(0xffffff, 1.6);
  light.position.set(-1, 2, 3);
  scene.add(light);
  const fill = new THREE.DirectionalLight(0xe5efff, 0.65);
  fill.position.set(2, -1, 2);
  scene.add(fill);
  const material = new THREE.MeshStandardMaterial({
    color: DEFAULT_PREVIEW_MATERIAL.color,
    roughness: DEFAULT_PREVIEW_MATERIAL.roughness,
    metalness: DEFAULT_PREVIEW_MATERIAL.metalness,
  });
  const cutMaterial = new THREE.MeshStandardMaterial();
  const plywoodLayers = { value: 0 };
  // A world-space pattern suggests plywood plies without altering cut geometry.
  cutMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.previewPlywood = plywoodLayers;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 previewWorldPosition;',
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\npreviewWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 previewWorldPosition;\nuniform float previewPlywood;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float ply = 0.72 + 0.28 * smoothstep(0.15, 0.5, abs(sin(previewWorldPosition.z * 5.7)));
        diffuseColor.rgb *= mix(1.0, ply, previewPlywood);`,
      );
  };
  const engraveMaterial = new THREE.MeshStandardMaterial();
  const scoreMaterial = new THREE.MeshStandardMaterial();
  const surfaceMaterials = [
    material,
    cutMaterial,
    engraveMaterial,
    scoreMaterial,
  ];
  const meshes: THREE.BufferGeometry[] = [];
  const sliceMeshes: {
    mesh: THREE.Mesh;
    index: number;
    referenceDepth: number;
  }[] = [];
  const textures = new Map<string, MaterialTexture>();
  const previewTextures = new Map<string, THREE.Texture>();
  const swatchTextures = new Map<string, THREE.Texture>();
  // Dense geometry and multisampling prevent visible facets on the sphere silhouette.
  const previewGeometry = new THREE.SphereGeometry(1, 96, 64);
  const previewMaterial = new THREE.MeshStandardMaterial();
  const previewTarget = new THREE.WebGLRenderTarget(
    MATERIAL_PREVIEW_PIXELS,
    MATERIAL_PREVIEW_PIXELS,
  );
  previewTarget.samples = 4;
  previewTarget.texture.colorSpace = THREE.SRGBColorSpace;
  const navigationEvents = new AbortController();
  let renderer: THREE.WebGLRenderer | undefined;
  let environmentTarget: THREE.WebGLRenderTarget | undefined;
  let controls: OrbitControls | undefined;
  let resize: ResizeObserver | undefined;
  let themeObserver: MutationObserver | undefined;
  let disposed = false;
  /** Releases all allocated native GPU objects and interaction listeners. */
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    navigationEvents.abort();
    resize?.disconnect();
    themeObserver?.disconnect();
    controls?.dispose();
    meshes.forEach((geometry) => geometry.dispose());
    textures.forEach(({ texture }) => texture.dispose());
    previewTextures.forEach((texture) => texture.dispose());
    swatchTextures.forEach((texture) => texture.dispose());
    previewGeometry.dispose();
    previewMaterial.dispose();
    previewTarget.dispose();
    environmentTarget?.dispose();
    surfaceMaterials.forEach((surface) => surface.dispose());
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer?.domElement.remove();
  }
  try {
    /** Maps sheet-local, downward Y coordinates to the centred Three.js plane. */
    function map(point: WorldPoint): THREE.Vector2 {
      return new THREE.Vector2(point.x - width / 2, height / 2 - point.y);
    }
    /** Creates one 2D polygon and its holes for exact extrusion of a cross-section. */
    function shapeFromRegion(region: PreviewRegion): THREE.Shape {
      const shape = new THREE.Shape(region.outline.map(map));
      for (const hole of region.holes)
        shape.holes.push(new THREE.Path(hole.map(map)));
      return shape;
    }
    for (const [sliceIndex, slice] of (solid?.slices ?? []).entries()) {
      if (!slice.regions.length) continue;
      const geometry = new THREE.ExtrudeGeometry(
        slice.regions.map(shapeFromRegion),
        { depth: slice.depth, bevelEnabled: false, steps: 1 },
      );
      meshes.push(geometry);
      assignPreviewSurfaceGroups(geometry, sliceIndex);
      anchorSurfaceUvs(geometry, solid!.bounds);
      const positions = geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i++)
        if (
          ![positions.getX(i), positions.getY(i), positions.getZ(i)].every(
            Number.isFinite,
          )
        )
          throw new Error('The preview mesh contains invalid geometry.');
      const mesh = new THREE.Mesh(geometry, surfaceMaterials);
      mesh.position.z = slice.bottom;
      scene.add(mesh);
      sliceMeshes.push({
        mesh,
        index: sliceIndex,
        referenceDepth: slice.depth,
      });
    }
    try {
      // Preserve depth precision between the 0.1 mm recessed preview slices.
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        logarithmicDepthBuffer: true,
      });
    } catch {
      throw new Error('This browser cannot create a WebGL 3D preview.');
    }
    // A neutral studio environment supplies reflections independently of the backdrop.
    const environment = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(renderer);
    try {
      environmentTarget = pmrem.fromScene(environment, 0.04);
      scene.environment = environmentTarget.texture;
      scene.environmentIntensity = 0.65;
    } finally {
      environment.dispose();
      pmrem.dispose();
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;
    /** Moving between monitors can change density without resizing the canvas.
     * Keep the existing 2× limit on GPU memory use. */
    function followDisplay(): void {
      if (!renderer || disposed) return;
      const density = window.devicePixelRatio || 1;
      renderer.setPixelRatio(Math.min(density, 2));
      window.matchMedia(`(resolution: ${density}dppx)`).addEventListener(
        'change',
        () => {
          followDisplay();
          render();
        },
        { once: true, signal: navigationEvents.signal },
      );
    }
    followDisplay();
    renderer.domElement.className = 'preview-3d-canvas';
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute(
      'aria-label',
      '3D preview. Drag to orbit, Space and drag or middle- or right-drag to pan, and scroll to zoom.',
    );
    renderer.domElement.title =
      'Drag to orbit. Space + drag or middle/right drag to pan. Scroll to zoom.';
    container.replaceChildren(renderer.domElement);
    const rect = container.getBoundingClientRect();
    const aspect = Math.max(rect.width, 1) / Math.max(rect.height, 1);
    const fov = 38;
    let currentThickness: number = PREVIEW_3D.sheetThickness;
    /** Computes a framing distance from the current viewport aspect ratio. */
    function framingDistance(viewAspect: number): number {
      const radius = Math.hypot(width, height, currentThickness) / 2;
      const verticalHalf = THREE.MathUtils.degToRad(fov / 2);
      const horizontalHalf = Math.atan(Math.tan(verticalHalf) * viewAspect);
      return Math.max(
        (radius / Math.sin(Math.min(verticalHalf, horizontalHalf))) * 1.15,
        10,
      );
    }
    const distance = framingDistance(aspect);
    const camera = new THREE.PerspectiveCamera(
      fov,
      aspect,
      Math.max(0.001, distance / 10000),
      distance * 100,
    );
    camera.position.set(distance * 0.55, -distance * 0.6, distance * 0.75);
    /** Draws a frame only on view changes; no animation loop runs while idle. */
    function render(): void {
      if (!disposed && renderer) renderer.render(scene, camera);
    }
    /** Resizes the existing cross-sections from their original geometry, in mm. */
    function setDimensions(sheetThickness: number, engraveDepth: number): void {
      if (disposed) return;
      const depths = previewDepthSlices(
        sheetThickness,
        engraveDepth,
        PREVIEW_3D.scoreDepth,
      );
      for (const { mesh, index, referenceDepth } of sliceMeshes) {
        mesh.position.z = depths[index].bottom;
        mesh.scale.z = depths[index].depth / referenceDepth;
      }
      // Keep the same relative view as the centre of the sheet moves vertically.
      const shift = (sheetThickness - currentThickness) / 2;
      currentThickness = sheetThickness;
      if (controls) {
        controls.target.z += shift;
        camera.position.z += shift;
        controls.update();
      }
      render();
    }
    let currentMaterial = DEFAULT_PREVIEW_MATERIAL;
    let materialPreviews: readonly MaterialPreview[] = [];
    /** Starts one lazy image load and ignores completion after the preview closes. */
    function getTexture(key: string, url: string): MaterialTexture {
      const existing = textures.get(key);
      if (existing) return existing;
      const record: MaterialTexture = {
        texture: new THREE.Texture(),
        ready: false,
        failed: false,
      };
      record.texture = new THREE.TextureLoader().load(
        url,
        () => {
          if (disposed || textures.get(key) !== record) return;
          record.ready = true;
          if (textureKey(currentMaterial) === key) setMaterial(currentMaterial);
          renderMaterialPreviews();
        },
        undefined,
        () => {
          if (disposed || textures.get(key) !== record) return;
          record.failed = true;
          if (textureKey(currentMaterial) === key) setMaterial(currentMaterial);
          renderMaterialPreviews();
        },
      );
      record.texture.colorSpace = THREE.SRGBColorSpace;
      record.texture.wrapS = THREE.RepeatWrapping;
      record.texture.wrapT = THREE.RepeatWrapping;
      record.texture.repeat.setScalar(1 / TEXTURE_TILE_MM);
      record.texture.anisotropy =
        renderer?.capabilities.getMaxAnisotropy() ?? 1;
      textures.set(key, record);
      return record;
    }
    /** Built-in names and owned blob URLs uniquely identify texture images. */
    function textureKey(preset: PreviewMaterial): string | undefined {
      return preset.textureUrl ?? preset.texture;
    }
    /** Resolves either an uploaded image or a bundled texture on demand. */
    function materialTexture(
      preset: PreviewMaterial,
    ): MaterialTexture | undefined {
      const key = textureKey(preset);
      if (!key) return undefined;
      return getTexture(
        key,
        preset.textureUrl ?? TEXTURE_URLS[preset.texture!],
      );
    }
    /** Keeps sphere shading consistent with the material applied to the sheet. */
    function applySurface(
      surface: THREE.MeshStandardMaterial,
      preset: PreviewMaterial,
      map: THREE.Texture | null,
    ): boolean {
      const isWood =
        preset.category === 'wood' ||
        ['birch', 'oak', 'walnut', 'mdf'].includes(preset.texture ?? '');
      const shaderChanged = Boolean(surface.map) !== Boolean(map);
      surface.color
        .set(
          preset.colorOverride ??
            (map && isWood ? (preset.textureTint ?? '#ffffff') : preset.color),
        )
        .multiplyScalar(preset.brightness ?? 1);
      surface.map = map;
      surface.bumpMap = map;
      surface.bumpScale = isWood
        ? 0.045
        : preset.finish === 'brushed'
          ? 0.012
          : 0.002;
      surface.roughness = preset.roughness;
      surface.metalness = preset.metalness;
      const opacity = preset.opacity ?? 1;
      const transparent = opacity < 1;
      const transparencyChanged = surface.transparent !== transparent;
      surface.opacity = opacity;
      surface.transparent = transparent;
      surface.depthWrite = !transparent;
      if (shaderChanged || transparencyChanged) surface.needsUpdate = true;
      return isWood;
    }

    // A single offscreen target and sphere are reused across all visible swatches.
    const previewScene = new THREE.Scene();
    previewScene.environment = scene.environment;
    previewScene.environmentIntensity = scene.environmentIntensity;
    previewScene.add(new THREE.HemisphereLight(0xffffff, 0xb9b5ae, 1.15));
    const previewLight = new THREE.DirectionalLight(0xffffff, 1.6);
    previewLight.position.copy(light.position);
    const previewFill = new THREE.DirectionalLight(0xe5efff, 0.65);
    previewFill.position.copy(fill.position);
    previewScene.add(
      previewLight,
      previewFill,
      new THREE.Mesh(previewGeometry, previewMaterial),
    );
    const previewCamera = new THREE.OrthographicCamera(
      -1.15,
      1.15,
      1.15,
      -1.15,
      0.1,
      10,
    );
    previewCamera.position.z = 4;
    const previewPixels = new Uint8Array(MATERIAL_PREVIEW_PIXELS ** 2 * 4);
    /** Renders preset spheres with the same textures and lighting as the model. */
    function renderMaterialPreviews(previews = materialPreviews): void {
      if (disposed || !renderer || !previews.length) return;
      const previousTarget = renderer.getRenderTarget();
      const previousColor = renderer.getClearColor(new THREE.Color()).clone();
      const previousAlpha = renderer.getClearAlpha();
      renderer.setClearColor(0xffffff, 0);
      for (const { preset, canvas } of previews) {
        // Reading pixels binds the resolved framebuffer; rebind the multisampled
        // target so each preset renders into it before the next resolve.
        renderer.setRenderTarget(previewTarget);
        const key = textureKey(preset);
        // Built-in thumbnails are procedural; only a selected sheet loads its photo.
        // Uploaded swatches load the user's own file so it remains recognisable.
        const record = key
          ? preset.textureUrl
            ? materialTexture(preset)
            : textures.get(key)
          : undefined;
        let map = key ? previewTextures.get(key) : undefined;
        if (!map && key && record?.ready) {
          // Sphere UVs span 0–1, unlike the sheet's millimetre-based UVs.
          map = record.texture.clone();
          map.repeat.set(1, 1);
          map.needsUpdate = true;
          previewTextures.set(key, map);
        }
        if (!map && !preset.textureUrl && preset.texture) {
          map = swatchTextures.get(preset.name);
          if (!map) {
            map = createSwatchTexture(preset);
            swatchTextures.set(preset.name, map);
          }
        }
        applySurface(previewMaterial, preset, map ?? null);
        renderer.clear();
        renderer.render(previewScene, previewCamera);
        renderer.readRenderTargetPixels(
          previewTarget,
          0,
          0,
          MATERIAL_PREVIEW_PIXELS,
          MATERIAL_PREVIEW_PIXELS,
          previewPixels,
        );
        const context = canvas.getContext('2d');
        if (!context) continue;
        const image = context.createImageData(
          MATERIAL_PREVIEW_PIXELS,
          MATERIAL_PREVIEW_PIXELS,
        );
        // WebGL reads from the bottom up, while Canvas reads from the top down.
        const rowBytes = MATERIAL_PREVIEW_PIXELS * 4;
        for (let y = 0; y < MATERIAL_PREVIEW_PIXELS; y++)
          image.data.set(
            previewPixels.subarray(
              (MATERIAL_PREVIEW_PIXELS - 1 - y) * rowBytes,
              (MATERIAL_PREVIEW_PIXELS - y) * rowBytes,
            ),
            y * rowBytes,
          );
        context.putImageData(image, 0, 0);
      }
      renderer.setRenderTarget(previousTarget);
      renderer.setClearColor(previousColor, previousAlpha);
    }
    /** Updates only the visible tab, loading its textures on demand. */
    function setMaterialPreviews(previews: readonly MaterialPreview[]): void {
      materialPreviews = previews;
      renderMaterialPreviews();
    }
    /** Redraws edited swatches without rerendering the entire material list. */
    function updateMaterialPreviews(
      previews: readonly MaterialPreview[],
    ): void {
      renderMaterialPreviews(previews);
    }
    /** Applies a preview-only appearance without changing the model geometry. */
    function setMaterial(preset: PreviewMaterial): void {
      if (disposed) return;
      currentMaterial = preset;
      const record = materialTexture(preset);
      const map = record?.ready ? record.texture : null;
      const shaderChanged = Boolean(material.map) !== Boolean(map);
      // Wood textures contain their own colours; neutral plastic and metal maps are tinted.
      const isWood = applySurface(material, preset, map);
      plywoodLayers.value = preset.plywood ? 1 : 0;
      // Laser effects are visual approximations; the actual recess and cut geometry is unchanged.
      if (isWood) {
        cutMaterial.color.set(preset.cutColor ?? '#68452d');
        engraveMaterial.color.set(preset.engraveColor ?? '#875c38');
        scoreMaterial.color
          .set(preset.engraveColor ?? '#875c38')
          .lerp(new THREE.Color('#d0ae7d'), 0.25);
      } else if (
        preset.texture === 'acrylic' ||
        preset.category === 'plastic'
      ) {
        cutMaterial.color
          .set(preset.colorOverride ?? preset.color)
          .multiplyScalar(0.7);
        engraveMaterial.color.set(preset.colorOverride ?? preset.color);
        if (engraveMaterial.color.getHSL({ h: 0, s: 0, l: 0 }).l > 0.75)
          engraveMaterial.color.multiplyScalar(0.6);
        else engraveMaterial.color.lerp(new THREE.Color('#ffffff'), 0.65);
        scoreMaterial.color
          .set(preset.colorOverride ?? preset.color)
          .lerp(new THREE.Color('#ffffff'), 0.5);
      } else {
        cutMaterial.color
          .set(preset.colorOverride ?? preset.cutColor ?? preset.color)
          .multiplyScalar(preset.cutColor && !preset.colorOverride ? 1 : 0.65);
        engraveMaterial.color
          .set(preset.colorOverride ?? preset.engraveColor ?? preset.color)
          .multiplyScalar(
            preset.engraveColor && !preset.colorOverride ? 1 : 0.7,
          );
        scoreMaterial.color
          .set(preset.colorOverride ?? preset.color)
          .multiplyScalar(0.8);
      }
      for (const detail of [cutMaterial, engraveMaterial, scoreMaterial]) {
        detail.color.multiplyScalar(preset.brightness ?? 1);
        detail.map = detail === cutMaterial ? null : map;
        detail.bumpMap = detail.map;
        detail.bumpScale = material.bumpScale;
        detail.roughness = Math.max(material.roughness, isWood ? 0.85 : 0.5);
        detail.metalness = isWood ? 0 : preset.metalness;
        const transparent = (preset.opacity ?? 1) < 1;
        if (detail.transparent !== transparent) detail.needsUpdate = true;
        detail.opacity = preset.opacity ?? 1;
        detail.transparent = transparent;
        detail.depthWrite = !transparent;
      }
      if (shaderChanged)
        surfaceMaterials.forEach((surface) => (surface.needsUpdate = true));
      onTextureError(
        record?.failed ? 'Material texture could not be loaded.' : '',
      );
      render();
    }
    /** Releases a deleted upload; built-in maps remain cached until preview close. */
    function releaseMaterial(preset: PreviewMaterial): void {
      const key = preset.textureUrl;
      if (!key) return;
      textures.get(key)?.texture.dispose();
      textures.delete(key);
      previewTextures.get(key)?.dispose();
      previewTextures.delete(key);
    }
    const canvas = renderer.domElement;
    let spaceHeld = false;
    let panPointer: number | undefined;
    /** Updates the left-button mapping and cursor without changing the camera. */
    function updatePanMode(): void {
      if (controls)
        controls.mouseButtons.LEFT = spaceHeld
          ? THREE.MOUSE.PAN
          : THREE.MOUSE.ROTATE;
      canvas.style.cursor =
        panPointer !== undefined ? 'grabbing' : spaceHeld ? 'grab' : '';
    }
    /** Configures orbit controls for the camera's current up direction. */
    function connectControls(target: THREE.Vector3): OrbitControls {
      const orbit = new OrbitControls(camera, renderer!.domElement);
      orbit.target.copy(target);
      orbit.enableDamping = false;
      orbit.mouseButtons.LEFT = spaceHeld
        ? THREE.MOUSE.PAN
        : THREE.MOUSE.ROTATE;
      orbit.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
      orbit.listenToKeyEvents(renderer!.domElement);
      orbit.addEventListener('change', render);
      orbit.update();
      return orbit;
    }
    controls = connectControls(new THREE.Vector3(0, 0, currentThickness / 2));
    setMaterial(DEFAULT_PREVIEW_MATERIAL);
    const navigationSignal = navigationEvents.signal;
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        canvas.focus({ preventScroll: true });
        if (
          event.button === 1 ||
          event.button === 2 ||
          (event.button === 0 && spaceHeld)
        ) {
          panPointer = event.pointerId;
          updatePanMode();
        }
      },
      { capture: true, signal: navigationSignal },
    );
    canvas.addEventListener(
      'mousedown',
      (event) => {
        if (event.button === 1) event.preventDefault();
      },
      { signal: navigationSignal },
    );
    /** Ends cursor feedback after releasing or cancelling the captured pointer. */
    function endPan(event: PointerEvent): void {
      if (event.pointerId !== panPointer) return;
      panPointer = undefined;
      updatePanMode();
    }
    canvas.addEventListener('pointerup', endPan, { signal: navigationSignal });
    canvas.addEventListener('pointercancel', endPan, {
      signal: navigationSignal,
    });
    canvas.addEventListener(
      'blur',
      () => {
        delete canvas.dataset.panFocus;
        spaceHeld = false;
        updatePanMode();
      },
      { signal: navigationSignal },
    );
    window.addEventListener(
      'keydown',
      (event) => {
        if (
          event.code !== 'Space' ||
          document.activeElement !== canvas ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        // Space starts navigation rather than requesting a keyboard-focus outline.
        canvas.dataset.panFocus = '';
        spaceHeld = true;
        updatePanMode();
      },
      { signal: navigationSignal },
    );
    /** Restores the opening orientation and fits the model to the current viewport. */
    function resetCamera(): void {
      if (disposed || !controls) return;
      const rect = container.getBoundingClientRect();
      const currentAspect = Math.max(rect.width, 1) / Math.max(rect.height, 1);
      const frame = framingDistance(currentAspect);
      controls.dispose();
      camera.up.set(0, 1, 0);
      camera.position.set(frame * 0.55, -frame * 0.6, frame * 0.75);
      camera.near = Math.max(0.001, frame / 10000);
      camera.far = frame * 100;
      camera.updateProjectionMatrix();
      controls = connectControls(new THREE.Vector3(0, 0, currentThickness / 2));
      render();
    }
    window.addEventListener(
      'keyup',
      (event) => {
        if (event.code !== 'Space' || !spaceHeld) return;
        event.preventDefault();
        spaceHeld = false;
        updatePanMode();
      },
      { signal: navigationSignal },
    );
    window.addEventListener(
      'blur',
      () => {
        spaceHeld = false;
        if (panPointer !== undefined && canvas.hasPointerCapture(panPointer))
          canvas.releasePointerCapture(panPointer);
        panPointer = undefined;
        // Recreate controls to discard any gesture interrupted by focus loss.
        if (controls) {
          const target = controls.target.clone();
          controls.dispose();
          controls = connectControls(target);
        }
        updatePanMode();
      },
      { signal: navigationSignal },
    );
    /** Changes orientation around the current target while retaining pan and zoom. */
    function setView(view: PreviewView): void {
      if (disposed || !controls) return;
      const target = controls.target.clone();
      const zoomDistance = camera.position.distanceTo(target);
      controls.dispose();
      const direction = new THREE.Vector3();
      if (view === 'top') {
        direction.set(0, 0, 1);
        camera.up.set(0, 1, 0);
      } else if (view === 'front') {
        direction.set(0, -1, 0);
        camera.up.set(0, 0, 1);
      } else if (view === 'right') {
        direction.set(1, 0, 0);
        camera.up.set(0, 0, 1);
      } else {
        direction.set(0.55, -0.6, 0.75).normalize();
        camera.up.set(0, 1, 0);
      }
      camera.position.copy(target).addScaledVector(direction, zoomDistance);
      controls = connectControls(target);
      render();
    }
    resize = new ResizeObserver(() => {
      const size = container.getBoundingClientRect();
      if (!renderer || size.width <= 0 || size.height <= 0) return;
      renderer.setSize(size.width, size.height, false);
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
      render();
    });
    resize.observe(container);
    // System appearance can change while the 3D modal is open.
    themeObserver = new MutationObserver(() => {
      const background = getComputedStyle(container)
        .getPropertyValue('--canvas-background')
        .trim();
      (scene.background as THREE.Color).set(background || '#fafafa');
      render();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-mode', 'style'],
    });
    renderer.setSize(rect.width, rect.height, false);
    render();
    return {
      isEmpty: !solid,
      setView,
      resetCamera,
      setMaterial,
      releaseMaterial,
      setDimensions,
      setMaterialPreviews,
      updateMaterialPreviews,
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
