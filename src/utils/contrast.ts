type Rgb = readonly [number, number, number];

export interface ContrastPaint {
  foregroundOpacity?: number;
  backgroundOpacity?: number;
  groupOpacity?: number;
  canvas?: string;
}

function rgb(value: string): Rgb {
  const match = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value);
  if (!match) throw new TypeError("Expected an RGB hexadecimal color.");
  const hex =
    match[1].length === 3
      ? [...match[1]].map((digit) => digit + digit).join("")
      : match[1];
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

function alpha(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError("Opacity must be between zero and one.");
  }
  return value;
}

function composite(front: Rgb, back: Rgb, opacity: number): Rgb {
  return [
    front[0] * opacity + back[0] * (1 - opacity),
    front[1] * opacity + back[1] * (1 - opacity),
    front[2] * opacity + back[2] * (1 - opacity),
  ];
}

function luminance(color: Rgb): number {
  const linear = color.map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

export function contrastRatio(
  foreground: string,
  background: string,
  paint: ContrastPaint = {},
): number {
  const foregroundOpacity = alpha(paint.foregroundOpacity ?? 1);
  const backgroundOpacity = alpha(paint.backgroundOpacity ?? 1);
  const groupOpacity = alpha(paint.groupOpacity ?? 1);
  if (!paint.canvas && (backgroundOpacity !== 1 || groupOpacity !== 1)) {
    throw new TypeError(
      "Translucent backgrounds and groups require their canvas color.",
    );
  }
  const canvas = rgb(paint.canvas ?? background);
  const back = composite(rgb(background), canvas, backgroundOpacity);
  const front = composite(rgb(foreground), back, foregroundOpacity);
  const backgroundLuminance = luminance(composite(back, canvas, groupOpacity));
  const foregroundLuminance = luminance(composite(front, canvas, groupOpacity));
  return (
    (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05)
  );
}
