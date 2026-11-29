import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { tokens } from "../src/theme/tokens";
import { contrastRatio, type ContrastPaint } from "../src/utils/contrast";

const { colors } = tokens;
type PaintCase = {
  foreground: string;
  background: string;
  name: string;
  paint?: ContrastPaint;
};
const textRoles = {
  "text-main": {
    color: colors.textMain,
    backgrounds: [
      colors.bg,
      colors.surface,
      colors.surfaceMuted,
      colors.primaryLight,
      colors.primarySurface,
      colors.error.bg,
      colors.success.bg,
      colors.warning.bg,
      colors.info.bg,
      colors.borderLight,
    ],
  },
  "text-muted": {
    color: colors.textMuted,
    backgrounds: [
      colors.bg,
      colors.surface,
      colors.surfaceMuted,
      colors.primaryLight,
      colors.primarySurface,
    ],
  },
  "text-soft": {
    color: colors.textSoft,
    backgrounds: [
      colors.bg,
      colors.surface,
      colors.surfaceMuted,
      colors.primaryLight,
      colors.primarySurface,
    ],
  },
  "text-light": {
    color: colors.textLight,
    backgrounds: [
      colors.bg,
      colors.surface,
      colors.surfaceMuted,
      colors.primarySurface,
      colors.error.bg,
    ],
  },
  "text-strong": {
    color: colors.textStrong,
    backgrounds: [colors.bg, colors.surface, colors.surfaceMuted],
  },
  primary: {
    color: colors.primary,
    backgrounds: [
      colors.bg,
      colors.surface,
      colors.surfaceMuted,
      colors.primaryLight,
      colors.primarySurface,
    ],
  },
  "primary-dark": {
    color: colors.primaryDark,
    backgrounds: [colors.bg, colors.primaryLight, colors.primarySurface],
  },
  "on-primary": {
    color: colors.onPrimary,
    backgrounds: [
      colors.primary,
      colors.primaryDark,
      colors.secondary,
      colors.primaryHover,
      colors.error.text,
      colors.error.pressed,
    ],
  },
  "error-accent": {
    color: colors.error.accent,
    backgrounds: [colors.bg, colors.surface, colors.error.bg],
  },
  "error-badge-text": {
    color: colors.error.badgeText,
    backgrounds: [colors.error.badgeBg, colors.bg],
  },
  "error-text": {
    color: colors.error.text,
    backgrounds: [colors.bg, colors.error.bg, colors.error.badgeBg],
  },
  "success-badge-text": {
    color: colors.success.badgeText,
    backgrounds: [colors.success.badgeBg],
  },
  "success-text": {
    color: colors.success.text,
    backgrounds: [colors.bg, colors.success.bg],
  },
  "warning-badge-text": {
    color: colors.warning.badgeText,
    backgrounds: [colors.warning.badgeBg, colors.warning.bg],
  },
  "warning-text": {
    color: colors.warning.text,
    backgrounds: [colors.bg, colors.warning.bg],
  },
  "info-badge-text": {
    color: colors.info.badgeText,
    backgrounds: [colors.info.badgeBg],
  },
};

const cases: PaintCase[] = Object.entries(textRoles).flatMap(([role, value]) =>
  value.backgrounds.map((background, index) => ({
    name: `${role} surface ${index + 1}`,
    foreground: value.color,
    background,
  })),
);
for (const opacity of [0.4, 0.5, 0.7]) {
  for (const role of [
    "text-main",
    "text-muted",
    "text-soft",
    "text-light",
    "primary",
    "primary-dark",
  ] as const) {
    cases.push({
      name: `${role} on primary-surface/${opacity * 100}`,
      foreground: textRoles[role].color,
      background: colors.primarySurface,
      paint: { backgroundOpacity: opacity, canvas: colors.bg },
    });
  }
}
cases.push({
  name: "disabled button label",
  foreground: colors.textSoft,
  background: colors.surfaceMuted,
});
cases.push({
  name: "selected dropdown row while pressed",
  foreground: colors.primary,
  background: colors.surfaceMuted,
});
cases.push({
  name: "unselected weekday",
  foreground: colors.textSoft,
  background: colors.surfaceMuted,
});
cases.push({
  name: "selected primary button while pressed",
  foreground: colors.onPrimary,
  background: colors.primary,
});
cases.push({
  name: "calendar break badge in unavailable slot",
  foreground: colors.warning.badgeText,
  background: colors.warning.badgeBg,
});
cases.push({
  name: "booking details error on primary-surface/70 over surface",
  foreground: colors.error.badgeText,
  background: colors.primarySurface,
  paint: { backgroundOpacity: 0.7, canvas: colors.surface },
});

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory()
      ? sourceFiles(path)
      : /\.(?:ts|tsx|js|jsx)$/.test(entry.name)
        ? [path]
        : [];
  });
}

test("calculates standard sRGB contrast and catches the previous palette failures", () => {
  assert.equal(contrastRatio("#000000", "#ffffff"), 21);
  assert.equal(contrastRatio("#ffffff", "#ffffff"), 1);
  assert.equal(contrastRatio("#123", "#112233"), 1);
  assert.ok(Math.abs(contrastRatio("#259487", "#ffffff") - 3.7073) < 0.0001);
  assert.ok(Math.abs(contrastRatio("#9ca3af", "#ffffff") - 2.5388) < 0.0001);
  assert.ok(
    contrastRatio("#ffffff", "#259487", { foregroundOpacity: 0.8 }) < 3,
  );
});

test("accounts for foreground, background and group opacity without assuming the underlay", () => {
  assert.equal(
    contrastRatio("#000000", "#ffffff", { foregroundOpacity: 0 }),
    1,
  );
  assert.equal(
    contrastRatio("#000000", "#ffffff", { groupOpacity: 0, canvas: "#ffffff" }),
    1,
  );
  assert.equal(
    contrastRatio("#ffffff", "#000000", {
      backgroundOpacity: 0,
      canvas: "#ffffff",
    }),
    1,
  );
  assert.ok(
    contrastRatio("#000000", "#ffffff", { foregroundOpacity: 0.7 }) < 21,
  );
  assert.ok(
    contrastRatio("#ffffff", "#1d7369", {
      groupOpacity: 0.7,
      canvas: "#ffffff",
    }) < 4.5,
  );
  assert.throws(
    () => contrastRatio("#ffffff", "#000000", { backgroundOpacity: 0.5 }),
    /canvas/,
  );
  assert.throws(
    () => contrastRatio("#ffffff", "#000000", { groupOpacity: 0.5 }),
    /canvas/,
  );
  for (const opacity of [-0.1, 1.1, NaN, Infinity]) {
    assert.throws(
      () => contrastRatio("#ffffff", "#000000", { foregroundOpacity: opacity }),
      /Opacity/,
    );
  }
});

test("all applied normal text, placeholder, badge, selection and button surfaces meet4.5:1", () => {
  assert.ok(cases.length >= 75);
  const failures = cases
    .map((value) => ({
      ...value,
      ratio: contrastRatio(value.foreground, value.background, value.paint),
    }))
    .filter((value) => value.ratio < 4.5)
    .map((value) => `${value.name}: ${value.ratio.toFixed(4)}:1`);
  assert.deepEqual(failures, []);
});

test("every source text palette utility has measured surfaces and no text alpha override", () => {
  const files = ["app", "src"].flatMap(sourceFiles);
  const occurrences = files.flatMap((file) => {
    const source = readFileSync(file, "utf8");
    return [...source.matchAll(/\btext-med-([a-z][a-z-]*)(?:\/(\d+))?/g)].map(
      (match) => ({
        role: match[1],
        opacity: match[2],
        file: relative(process.cwd(), file),
      }),
    );
  });
  assert.ok(occurrences.length > 300);
  assert.deepEqual(
    occurrences.filter((value) => !(value.role in textRoles)),
    [],
  );
  assert.deepEqual(
    occurrences.filter(
      (value) => value.opacity !== undefined && value.opacity !== "100",
    ),
    [],
  );
});

test("interactive text keeps its painted opacity while Clay and background feedback remain available", () => {
  const faded = ["app", "src"].flatMap(sourceFiles).flatMap((file) => {
    const source = readFileSync(file, "utf8");
    return [...source.matchAll(/\bactive:opacity-(?:[0-9]|[1-9][0-9])\b/g)].map(
      () => relative(process.cwd(), file),
    );
  });
  assert.deepEqual(faded, []);
  for (const file of [
    "src/components/Button.tsx",
    "src/components/TabBar.tsx",
  ]) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /['"]opacity-(?:[0-9]|[1-9][0-9])['"]/);
  }
});
