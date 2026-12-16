// Creates consistently sized decorative UI icons from trusted SVG assets.

/** Options for displaying an icon, with size measured in CSS pixels. */
export interface IconOptions {
  readonly size?: number;
}

/** Parses a trusted SVG asset and returns a decorative icon at the requested size. */
export function createIcon(
  svgSource: string,
  options: IconOptions = {},
): SVGSVGElement {
  const size = options.size ?? 24;
  if (!Number.isFinite(size) || size <= 0) {
    throw new RangeError('Icon size must be a positive finite number');
  }

  // Only use bundled or otherwise trusted SVGs: DOMParser does not sanitize input.
  const parsed = new DOMParser().parseFromString(svgSource, 'image/svg+xml');
  const root = parsed.documentElement;
  if (
    parsed.querySelector('parsererror') ||
    root.localName !== 'svg' ||
    root.namespaceURI !== 'http://www.w3.org/2000/svg'
  ) {
    throw new Error('Icon source must be a valid SVG');
  }

  const icon = document.importNode(root, true) as unknown as SVGSVGElement;
  icon.setAttribute('width', String(size));
  icon.setAttribute('height', String(size));
  icon.classList.add('ui-icon');
  icon.style.setProperty('--ui-icon-base-size', `${size}px`);
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  return icon;
}
