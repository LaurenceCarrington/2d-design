// Converts between the colour panel's HSV controls and stored RGB colours.

/** Converts hue in degrees and saturation/value in [0, 1] to a six-digit RGB hex colour. */
export function hsvToHex(
  hue: number,
  saturation: number,
  value: number,
): string {
  const chroma = value * saturation;
  const section = (((hue % 360) + 360) % 360) / 60;
  const x = chroma * (1 - Math.abs((section % 2) - 1));
  const rgb =
    section < 1
      ? [chroma, x, 0]
      : section < 2
        ? [x, chroma, 0]
        : section < 3
          ? [0, chroma, x]
          : section < 4
            ? [0, x, chroma]
            : section < 5
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return `#${rgb
    .map((channel) =>
      Math.round((channel + value - chroma) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Converts a validated six-digit RGB hex colour to hue, saturation and brightness. */
export function hexToHsv(hex: string): {
  hue: number;
  saturation: number;
  value: number;
} {
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  );
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    delta = max - min;
  const hue = !delta
    ? 0
    : max === r
      ? 60 * (((g - b) / delta) % 6)
      : max === g
        ? 60 * ((b - r) / delta + 2)
        : 60 * ((r - g) / delta + 4);
  return {
    hue: (hue + 360) % 360,
    saturation: max ? delta / max : 0,
    value: max,
  };
}
